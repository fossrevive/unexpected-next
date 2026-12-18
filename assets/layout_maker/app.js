(function () {
  "use strict";

  var DIRS = ["nw", "n", "ne", "w", "c", "e", "sw", "s", "se"];
  var LEGACY_MAP = {
    key0: "c",
    key1: "nw",
    key2: "ne",
    key3: "sw",
    key4: "se",
    key5: "w",
    key6: "e",
    key7: "n",
    key8: "s"
  };

  var LENS_DELAY_MS = 320;
  var SOURCE_HOLD_MS = 210;
  var SUBSLOT_EXTRACT_MS = 260;
  var LENS_CUSHION_PX = 42;
  var ANCHOR_CUSHION_PX = 18;
  var LENS_REOPEN_COOLDOWN_MS = 260;
  var MOVE_SLOP_PX = 10;
  var MAX_UNDO = 60;
  var MIN_KEY_WIDTH = 0.2;
  var MAX_KEY_WIDTH = 10;
  var MAX_KEY_SHIFT = 10;
  var MIN_KB_WIDTH = 1;
  var MAX_KB_WIDTH = 40;

  var state = {
    model: null,
    undoStack: [],
    redoStack: [],
    activeTab: "letters",
    selected: null, // primary { rowIdx, keyIdx }
    selectedKeys: [], // array of { rowIdx, keyIdx }
    multiSelect: false,
    locPrefix: false
  };

  var drag = {
    timerId: null,
    active: false,
    mode: "clone", // "clone" | "reverse"
    token: "",
    origin: null, // { rowIdx, keyIdx, dir } when mode === "reverse"
    sourceEl: null,
    startX: 0,
    startY: 0,
    x: 0,
    y: 0,
    hoverKeyTimer: null,
    hoverKeyCoords: null, // { rowIdx, keyIdx }
    activeGutter: null,
    lastDragEndMs: 0
  };

  var lens = {
    open: false,
    mode: "drop", // "drop" | "reverse" | "edit"
    rowIdx: -1,
    keyIdx: -1,
    activeDir: null,
    anchorRect: null,
    closedCooldown: null, // { rowIdx, keyIdx, until }
    extractTimer: null,
    extractDir: null
  };

  var els = {};
  var pointerPos = { x: 0, y: 0 };

  function byId(id) {
    return document.getElementById(id);
  }

  function clearNode(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function setStatus(msg, kind) {
    els.statusBar.textContent = msg;
    els.statusBar.className = "status-bar " + (kind === "ok" ? "status-ok" : kind === "err" ? "status-err" : "status-info");
  }

  function cloneModel(m) {
    return JSON.parse(JSON.stringify(m));
  }

  function pushUndo() {
    state.undoStack.push(cloneModel(state.model));
    if (state.undoStack.length > MAX_UNDO) {
      state.undoStack.shift();
    }
    state.redoStack.length = 0;
    updateUndoButtons();
  }

  function undo() {
    if (state.undoStack.length === 0) return;
    state.redoStack.push(cloneModel(state.model));
    state.model = state.undoStack.pop();
    clearInvalidSelection();
    renderAll();
    updateUndoButtons();
    setStatus("Undid last change.", "info");
  }

  function redo() {
    if (state.redoStack.length === 0) return;
    state.undoStack.push(cloneModel(state.model));
    state.model = state.redoStack.pop();
    clearInvalidSelection();
    renderAll();
    updateUndoButtons();
    setStatus("Redid change.", "info");
  }

  function updateUndoButtons() {
    els.btnUndo.disabled = state.undoStack.length === 0;
    els.btnRedo.disabled = state.redoStack.length === 0;
  }

  function clampNumber(raw, min, max) {
    var trimmed = String(raw === undefined || raw === null ? "" : raw).trim();
    if (!trimmed) return null;
    var v = parseFloat(trimmed);
    if (!isFinite(v)) return null;
    if (v < min) v = min;
    if (v > max) v = max;
    return Math.round(v * 1000) / 1000;
  }

  function formatClamped(v) {
    return v === null ? "" : String(v);
  }

  function keySelIndex(r, k) {
    for (var i = 0; i < state.selectedKeys.length; i++) {
      if (state.selectedKeys[i].rowIdx === r && state.selectedKeys[i].keyIdx === k) {
        return i;
      }
    }
    return -1;
  }

  function isKeySelected(r, k) {
    return keySelIndex(r, k) !== -1;
  }

  function normalizeSelection() {
    var seen = {};
    var out = [];
    for (var i = 0; i < state.selectedKeys.length; i++) {
      var item = state.selectedKeys[i];
      if (!item || !state.model.rows[item.rowIdx] || !state.model.rows[item.rowIdx].keys[item.keyIdx]) {
        continue;
      }
      var key = item.rowIdx + ":" + item.keyIdx;
      if (!seen[key]) {
        seen[key] = true;
        out.push({ rowIdx: item.rowIdx, keyIdx: item.keyIdx });
      }
    }
    out.sort(function (a, b) {
      return a.rowIdx !== b.rowIdx ? a.rowIdx - b.rowIdx : a.keyIdx - b.keyIdx;
    });
    state.selectedKeys = out;
    if (state.selected && (!state.model.rows[state.selected.rowIdx] || !state.model.rows[state.selected.rowIdx].keys[state.selected.keyIdx])) {
      state.selected = out.length > 0 ? { rowIdx: out[0].rowIdx, keyIdx: out[0].keyIdx } : null;
    } else if (!state.selected && out.length > 0) {
      state.selected = { rowIdx: out[0].rowIdx, keyIdx: out[0].keyIdx };
    }
  }

  function setSingleSelection(r, k) {
    state.selected = { rowIdx: r, keyIdx: k };
    state.selectedKeys = [{ rowIdx: r, keyIdx: k }];
  }

  function toggleKeyInSelection(r, k) {
    var idx = keySelIndex(r, k);
    if (idx !== -1) {
      state.selectedKeys.splice(idx, 1);
      if (state.selected && state.selected.rowIdx === r && state.selected.keyIdx === k) {
        state.selected = state.selectedKeys.length > 0 ? state.selectedKeys[state.selectedKeys.length - 1] : null;
      }
    } else {
      state.selectedKeys.push({ rowIdx: r, keyIdx: k });
      state.selected = { rowIdx: r, keyIdx: k };
    }
    normalizeSelection();
  }

  function clearSelection() {
    state.multiSelect = false;
    state.selected = null;
    state.selectedKeys = [];
    updateSelectionClasses();
    renderInspector();
  }

  function clearInvalidSelection() {
    normalizeSelection();
  }

  function updateSelectionClasses() {
    var nodes = els.keyboardFrame.querySelectorAll(".canvas-key");
    for (var i = 0; i < nodes.length; i++) {
      var r = parseInt(nodes[i].getAttribute("data-row-idx"), 10);
      var k = parseInt(nodes[i].getAttribute("data-key-idx"), 10);
      var isPrimary = state.selected && state.selected.rowIdx === r && state.selected.keyIdx === k;
      var inMulti = state.selectedKeys.length > 0 && isKeySelected(r, k);
      nodes[i].classList.toggle("selected", !!isPrimary);
      nodes[i].classList.toggle("multi-selected", !!inMulti && (state.multiSelect || state.selectedKeys.length > 1));
    }
  }

  // --- Upstream XML Parser & Serializer ---

  function parseXmlToModel(xmlText) {
    var parser = new DOMParser();
    var doc = parser.parseFromString(xmlText, "application/xml");
    var parseErr = doc.getElementsByTagName("parsererror");
    if (parseErr && parseErr.length > 0) {
      throw new Error("XML parse error: " + (parseErr[0].textContent || "Malformed XML").trim());
    }
    var root = doc.documentElement;
    if (!root || root.tagName !== "keyboard") {
      throw new Error("Expected root tag <keyboard>, got <" + (root ? root.tagName : "none") + ">.");
    }

    var model = {
      name: root.getAttribute("name") || "Custom Layout",
      script: root.getAttribute("script") || "latin",
      numpad_script: root.getAttribute("numpad_script") || "",
      bottom_row: root.getAttribute("bottom_row") !== "false",
      embedded_number_row: root.getAttribute("embedded_number_row") === "true",
      locale_extra_keys: root.getAttribute("locale_extra_keys") !== "false",
      width: root.getAttribute("width") || "",
      rows: [],
      modmap: []
    };

    var children = root.children;
    for (var i = 0; i < children.length; i++) {
      var child = children[i];
      if (child.tagName === "row") {
        var rowObj = {
          height: child.getAttribute("height") || "",
          shift: child.getAttribute("shift") || "",
          scale: child.getAttribute("scale") || "",
          keys: []
        };
        var kNodes = child.children;
        for (var j = 0; j < kNodes.length; j++) {
          var kn = kNodes[j];
          if (kn.tagName !== "key") {
            throw new Error("Expecting <key> inside <row>, got <" + kn.tagName + ">.");
          }
          var slots = {};
          DIRS.forEach(function (dir) {
            var v = kn.getAttribute(dir);
            if (v !== null) slots[dir] = v;
          });
          Object.keys(LEGACY_MAP).forEach(function (legacyAttr) {
            var canonical = LEGACY_MAP[legacyAttr];
            var lv = kn.getAttribute(legacyAttr);
            if (lv !== null) {
              if (slots[canonical] !== undefined) {
                throw new Error("'" + legacyAttr + "' and '" + canonical + "' cannot be used on the same <key>.");
              }
              slots[canonical] = lv;
            }
          });
          rowObj.keys.push({
            slots: slots,
            width: kn.getAttribute("width") || "",
            shift: kn.getAttribute("shift") || "",
            role: kn.getAttribute("role") || "normal",
            indication: kn.getAttribute("indication") || "",
            anticircle: kn.getAttribute("anticircle") || ""
          });
        }
        model.rows.push(rowObj);
      } else if (child.tagName === "modmap") {
        var mNodes = child.children;
        for (var m = 0; m < mNodes.length; m++) {
          var mn = mNodes[m];
          if (mn.tagName !== "shift" && mn.tagName !== "fn" && mn.tagName !== "ctrl") {
            throw new Error("Expecting <shift>, <fn>, or <ctrl> inside <modmap>, got <" + mn.tagName + ">.");
          }
          model.modmap.push({
            kind: mn.tagName,
            a: mn.getAttribute("a") || "",
            b: mn.getAttribute("b") || ""
          });
        }
      } else {
        throw new Error("Unexpected tag <" + child.tagName + "> inside <keyboard>.");
      }
    }

    if (model.rows.length === 0) {
      model.rows.push({ height: "", shift: "", scale: "", keys: [{ slots: {}, width: "", shift: "", role: "normal", indication: "", anticircle: "" }] });
    }
    return model;
  }

  function escapeXmlAttr(val) {
    return String(val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function serializeModelToXml(model) {
    var lines = ['<?xml version="1.0" encoding="utf-8"?>'];
    var kbAttrs = [];
    if (model.name) kbAttrs.push('name="' + escapeXmlAttr(model.name) + '"');
    if (model.script) kbAttrs.push('script="' + escapeXmlAttr(model.script) + '"');
    if (model.numpad_script) kbAttrs.push('numpad_script="' + escapeXmlAttr(model.numpad_script) + '"');
    if (model.width) kbAttrs.push('width="' + escapeXmlAttr(model.width) + '"');
    if (!model.bottom_row) kbAttrs.push('bottom_row="false"');
    if (model.embedded_number_row) kbAttrs.push('embedded_number_row="true"');
    if (!model.locale_extra_keys) kbAttrs.push('locale_extra_keys="false"');
    lines.push("<keyboard" + (kbAttrs.length ? " " + kbAttrs.join(" ") : "") + ">");

    model.rows.forEach(function (row) {
      var rAttrs = [];
      if (row.height) rAttrs.push('height="' + escapeXmlAttr(row.height) + '"');
      if (row.shift) rAttrs.push('shift="' + escapeXmlAttr(row.shift) + '"');
      if (row.scale) rAttrs.push('scale="' + escapeXmlAttr(row.scale) + '"');
      lines.push("  <row" + (rAttrs.length ? " " + rAttrs.join(" ") : "") + ">");

      row.keys.forEach(function (key) {
        var kAttrs = [];
        if (key.width && Number(key.width) !== 1) kAttrs.push('width="' + escapeXmlAttr(key.width) + '"');
        if (key.shift && Number(key.shift) !== 0) kAttrs.push('shift="' + escapeXmlAttr(key.shift) + '"');
        if (key.role && key.role !== "normal") kAttrs.push('role="' + escapeXmlAttr(key.role) + '"');
        if (key.indication) kAttrs.push('indication="' + escapeXmlAttr(key.indication) + '"');
        if (key.anticircle) kAttrs.push('anticircle="' + escapeXmlAttr(key.anticircle) + '"');
        ["c", "nw", "n", "ne", "w", "e", "sw", "s", "se"].forEach(function (dir) {
          var v = key.slots[dir];
          if (v !== undefined && v !== null && v !== "") {
            kAttrs.push(dir + '="' + escapeXmlAttr(v) + '"');
          }
        });
        lines.push("    <key" + (kAttrs.length ? " " + kAttrs.join(" ") : "") + "/>");
      });
      lines.push("  </row>");
    });

    if (model.modmap && model.modmap.length > 0) {
      lines.push("  <modmap>");
      model.modmap.forEach(function (m) {
        lines.push('    <' + m.kind + ' a="' + escapeXmlAttr(m.a) + '" b="' + escapeXmlAttr(m.b) + '"/>');
      });
      lines.push("  </modmap>");
    }

    lines.push("</keyboard>");
    return lines.join("\n") + "\n";
  }

  // --- Rendering (strictly safe DOM element and text APIs) ---

  function syncMetaInputs() {
    if (document.activeElement !== els.metaName) {
      els.metaName.value = state.model.name || "";
    }
    if (els.metaWidth && document.activeElement !== els.metaWidth) {
      els.metaWidth.value = state.model.width || "";
    }
    els.metaScript.value = state.model.script || "latin";
    els.metaBottomRow.checked = !!state.model.bottom_row;
    els.metaEmbeddedNum.checked = !!state.model.embedded_number_row;
    els.metaLocaleExtra.checked = !!state.model.locale_extra_keys;
  }

  function makeCornerHandle(cornerClass, rowInsertIdx, edgeRowIdx, keyInsertSide) {
    var wrap = document.createElement("div");
    wrap.className = "corner-handle " + cornerClass;

    var hArm = document.createElement("div");
    hArm.className = "corner-arm corner-arm-h";
    hArm.setAttribute("data-gutter-type", "row");
    hArm.setAttribute("data-row-insert", String(rowInsertIdx));
    hArm.setAttribute("title", "Insert row");

    var vArm = document.createElement("div");
    vArm.className = "corner-arm corner-arm-v";
    vArm.setAttribute("data-gutter-type", "corner-key");
    vArm.setAttribute("data-row-idx", String(edgeRowIdx));
    vArm.setAttribute("data-key-side", keyInsertSide);
    vArm.setAttribute("title", "Insert key");

    wrap.appendChild(hArm);
    wrap.appendChild(vArm);
    return wrap;
  }

  function makeRowGutter(insertIdx) {
    var g = document.createElement("div");
    g.className = "row-gutter";
    g.setAttribute("data-gutter-type", "row");
    g.setAttribute("data-row-insert", String(insertIdx));
    var lbl = document.createElement("span");
    lbl.className = "row-gutter-label";
    lbl.textContent = "+ Insert Row";
    g.appendChild(lbl);
    g.addEventListener("click", function () {
      if (drag.active || Date.now() - drag.lastDragEndMs < 350) return;
      pushUndo();
      state.model.rows.splice(insertIdx, 0, {
        height: "",
        shift: "",
        scale: "",
        keys: [{ slots: {}, width: "", shift: "", role: "normal", indication: "", anticircle: "" }]
      });
      setSingleSelection(insertIdx, 0);
      renderAll();
      setStatus("Inserted new row #" + (insertIdx + 1) + ".", "ok");
    });
    return g;
  }

  function makeKeyGutter(rowIdx, insertIdx) {
    var g = document.createElement("div");
    g.className = "key-gutter";
    g.setAttribute("data-gutter-type", "key");
    g.setAttribute("data-row-idx", String(rowIdx));
    g.setAttribute("data-key-insert", String(insertIdx));
    var lbl = document.createElement("span");
    lbl.className = "key-gutter-label";
    lbl.textContent = "+";
    g.appendChild(lbl);
    g.addEventListener("click", function () {
      if (drag.active || Date.now() - drag.lastDragEndMs < 350) return;
      pushUndo();
      state.model.rows[rowIdx].keys.splice(insertIdx, 0, {
        slots: {},
        width: "",
        shift: "",
        role: "normal",
        indication: "",
        anticircle: ""
      });
      setSingleSelection(rowIdx, insertIdx);
      renderAll();
      setStatus("Inserted blank key in Row " + (rowIdx + 1) + ".", "ok");
    });
    return g;
  }

  function renderCanvas() {
    var frame = els.keyboardFrame;
    clearNode(frame);

    var rowCount = state.model.rows.length;
    frame.appendChild(makeCornerHandle("corner-nw", 0, 0, "left"));
    frame.appendChild(makeCornerHandle("corner-ne", 0, 0, "right"));
    frame.appendChild(makeCornerHandle("corner-sw", rowCount, Math.max(0, rowCount - 1), "left"));
    frame.appendChild(makeCornerHandle("corner-se", rowCount, Math.max(0, rowCount - 1), "right"));

    frame.appendChild(makeRowGutter(0));

    state.model.rows.forEach(function (row, rIdx) {
      var rowEl = document.createElement("div");
      rowEl.className = "kb-row";
      rowEl.appendChild(makeKeyGutter(rIdx, 0));

      row.keys.forEach(function (key, kIdx) {
        var keyEl = document.createElement("div");
        keyEl.className = "canvas-key role-" + (key.role || "normal");
        if (state.selected && state.selected.rowIdx === rIdx && state.selected.keyIdx === kIdx) {
          keyEl.classList.add("selected");
        }
        if ((state.multiSelect || state.selectedKeys.length > 1) && isKeySelected(rIdx, kIdx)) {
          keyEl.classList.add("multi-selected");
        }
        keyEl.setAttribute("data-row-idx", String(rIdx));
        keyEl.setAttribute("data-key-idx", String(kIdx));

        applyKeyElementMetrics(keyEl, key);

        DIRS.forEach(function (dir) {
          var cell = document.createElement("span");
          var tok = key.slots[dir] || "";
          cell.className = "slot-mini slot-" + dir;
          if (tok.indexOf("loc ") === 0) {
            cell.classList.add("slot-loc");
          }
          cell.textContent = tok ? globalDisplayLabel(tok) : "";
          keyEl.appendChild(cell);
        });

        attachCanvasKeyPointerHandlers(keyEl, rIdx, kIdx);
        rowEl.appendChild(keyEl);
        rowEl.appendChild(makeKeyGutter(rIdx, kIdx + 1));
      });

      frame.appendChild(rowEl);
      frame.appendChild(makeRowGutter(rIdx + 1));
    });
  }

  function applyKeyElementMetrics(keyEl, key) {
    var parsedW = clampNumber(key.width, MIN_KEY_WIDTH, MAX_KEY_WIDTH);
    var w = parsedW !== null ? parsedW : 1;
    var parsedSh = clampNumber(key.shift, 0, MAX_KEY_SHIFT);
    var sh = parsedSh !== null ? parsedSh : 0;

    keyEl.style.width = Math.max(24, Math.round(w * 42)) + "px";
    keyEl.style.marginLeft = sh > 0 ? Math.round(sh * 42) + "px" : "";

    var existingBadge = keyEl.querySelector(".canvas-key-shift-badge");
    if (sh > 0) {
      if (!existingBadge) {
        existingBadge = document.createElement("span");
        existingBadge.className = "canvas-key-shift-badge";
        keyEl.insertBefore(existingBadge, keyEl.firstChild);
      }
      existingBadge.textContent = "+" + formatClamped(sh);
    } else if (existingBadge && existingBadge.parentNode) {
      existingBadge.parentNode.removeChild(existingBadge);
    }
  }

  function patchSelectedKeyDom() {
    if (!state.selected) return;
    var r = state.selected.rowIdx;
    var k = state.selected.keyIdx;
    var keyObj = state.model.rows[r] && state.model.rows[r].keys[k];
    if (!keyObj) return;
    var keyEl = els.keyboardFrame.querySelector(
      '.canvas-key[data-row-idx="' + r + '"][data-key-idx="' + k + '"]'
    );
    if (!keyEl) return;
    keyEl.classList.remove("role-normal", "role-action", "role-space_bar", "role-suggestion");
    keyEl.classList.add("role-" + (keyObj.role || "normal"));
    applyKeyElementMetrics(keyEl, keyObj);
  }

  function globalDisplayLabel(tok) {
    return window.LayoutCatalog.displayLabelForToken(tok);
  }

  function renderInspector() {
    normalizeSelection();
    var selCount = state.selectedKeys.length;
    if (selCount === 0) {
      els.inspectorEmpty.classList.remove("hidden");
      els.inspectorControls.classList.add("hidden");
      if (els.inspEmptyMulti) {
        els.inspEmptyMulti.classList.toggle("btn-toggle-active", state.multiSelect);
        els.inspEmptyMulti.textContent = state.multiSelect ? "Selecting..." : "Select Keys";
      }
      return;
    }
    els.inspectorEmpty.classList.add("hidden");
    els.inspectorControls.classList.remove("hidden");

    var isMultiCount = selCount > 1;
    els.btnMultiSelect.classList.toggle("btn-toggle-active", state.multiSelect);
    els.btnMultiSelect.textContent = state.multiSelect ? "Select ✓" : "Select";
    els.btnSelClear.classList.toggle("hidden", !state.multiSelect && !isMultiCount);
    els.inspSingleProps.classList.toggle("hidden", isMultiCount);

    if (isMultiCount) {
      els.inspPosLabel.textContent = selCount + " keys";
      els.inspDelKey.textContent = "Delete " + selCount;
    } else {
      var r = state.selected.rowIdx;
      var k = state.selected.keyIdx;
      var keyObj = state.model.rows[r].keys[k];
      els.inspPosLabel.textContent = "R" + (r + 1) + " C" + (k + 1);
      els.inspDelKey.textContent = "Delete Key";
      if (document.activeElement !== els.inspWidth) {
        els.inspWidth.value = keyObj.width || "1";
      }
      if (document.activeElement !== els.inspShift) {
        els.inspShift.value = keyObj.shift || "0";
      }
      els.inspRole.value = keyObj.role || "normal";
      if (document.activeElement !== els.inspIndication) {
        els.inspIndication.value = keyObj.indication || "";
      }
      if (document.activeElement !== els.inspAnticircle) {
        els.inspAnticircle.value = keyObj.anticircle || "";
      }
    }
  }

  function renderCatalogTabs() {
    clearNode(els.catalogTabs);
    window.LayoutCatalog.GROUPS.forEach(function (grp) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cat-tab" + (grp.id === state.activeTab ? " active" : "");
      btn.textContent = grp.title;
      btn.addEventListener("click", function () {
        state.activeTab = grp.id;
        renderCatalogTabs();
        renderCatalogGrid();
      });
      els.catalogTabs.appendChild(btn);
    });
  }

  function showKeyInfo(item) {
    var info = window.LayoutCatalog.describeToken(item.token);
    els.infoGlyph.textContent = info.label || item.label;
    els.infoTitle.textContent = item.token + " — " + (item.label || "");
    els.infoDesc.textContent = info.desc;
  }

  function makeSourceChip(item) {
    var chip = document.createElement("div");
    chip.className = "source-key";
    chip.setAttribute("data-token", item.token);

    var g = document.createElement("div");
    g.className = "source-glyph";
    g.textContent = item.label;

    var t = document.createElement("div");
    t.className = "source-token";
    t.textContent = item.token;

    chip.appendChild(g);
    chip.appendChild(t);
    attachSourcePointerHandlers(chip, item);
    return chip;
  }

  function renderCatalogGrid() {
    clearNode(els.catalogGrid);
    var group = window.LayoutCatalog.GROUPS.filter(function (g) {
      return g.id === state.activeTab;
    })[0];
    if (!group) return;

    if (group.id === "custom") {
      var box = document.createElement("div");
      box.className = "custom-builder";

      var desc = document.createElement("div");
      desc.className = "info-desc";
      desc.textContent = "Build a custom key (legend:key_def) or macro (legend:ctrl,c) and hold the generated chip to drag it:";

      var row = document.createElement("div");
      row.className = "custom-builder-row";

      var input = document.createElement("input");
      input.type = "text";
      input.placeholder = "e.g. CopyAll:ctrl,a,ctrl,c  or  my@:'me@site.org'";
      input.value = "CA:ctrl,a,ctrl,c";

      var chipWrap = document.createElement("div");
      function rebuildCustomChip() {
        clearNode(chipWrap);
        var val = input.value.trim();
        if (!val) return;
        var label = window.LayoutCatalog.displayLabelForToken(val);
        chipWrap.appendChild(makeSourceChip({
          token: val,
          label: label,
          desc: "Custom definition '" + val + "'."
        }));
      }
      input.addEventListener("input", rebuildCustomChip);
      rebuildCustomChip();

      row.appendChild(input);
      row.appendChild(chipWrap);
      box.appendChild(desc);
      box.appendChild(row);
      els.catalogGrid.appendChild(box);
      return;
    }

    group.items.forEach(function (item) {
      els.catalogGrid.appendChild(makeSourceChip(item));
    });
  }

  function renderAll() {
    syncMetaInputs();
    renderCanvas();
    renderInspector();
  }

  // --- Drag & 3x3 Lens Engine ---

  function effectiveDragToken(baseToken) {
    if (drag.mode === "reverse") return baseToken;
    if (state.locPrefix && baseToken.indexOf("loc ") !== 0) {
      return "loc " + baseToken;
    }
    return baseToken;
  }

  function startGhostDrag(mode, token, x, y, origin, sourceEl) {
    drag.active = true;
    drag.mode = mode;
    drag.token = token;
    drag.origin = origin || null;
    drag.sourceEl = sourceEl || null;
    drag.x = x;
    drag.y = y;
    document.body.classList.add("is-dragging");
    if (drag.sourceEl) drag.sourceEl.classList.add("source-dragging");

    els.ghostLabel.textContent = globalDisplayLabel(token) || token;
    els.ghostToken.textContent = token;
    els.dragGhost.classList.toggle("ghost-reverse", mode === "reverse");
    els.dragGhost.classList.remove("hidden");
    updateGhostPosition(x, y);

    if (mode === "reverse") {
      els.catalogPanel.classList.add("palette-remove-target");
      setStatus("Dragging '" + token + "' out — drop on a key/gutter to move, or on the Source Catalog to remove.", "info");
    } else {
      els.catalogPanel.classList.add("palette-cancel-target");
      setStatus("Dragging '" + token + "' — hold 320ms over a key for 3x3 slots, or drop on a gutter.", "info");
    }
  }

  function updateGhostPosition(x, y) {
    els.dragGhost.style.left = x + "px";
    els.dragGhost.style.top = y + "px";
  }

  function clearHoverKeyTimer() {
    if (drag.hoverKeyTimer) {
      clearTimeout(drag.hoverKeyTimer);
      drag.hoverKeyTimer = null;
    }
    drag.hoverKeyCoords = null;
    var arming = els.keyboardFrame.querySelectorAll(".hover-arming");
    for (var i = 0; i < arming.length; i++) {
      arming[i].classList.remove("hover-arming");
    }
  }

  function clearActiveGutter() {
    if (drag.activeGutter) {
      drag.activeGutter.classList.remove("gutter-active");
      drag.activeGutter = null;
    }
  }

  function openLens(rowIdx, keyIdx, anchorEl, mode) {
    lens.open = true;
    lens.mode = mode; // "drop" | "reverse" | "edit"
    lens.rowIdx = rowIdx;
    lens.keyIdx = keyIdx;
    lens.activeDir = null;
    clearActiveGutter();

    var keyObj = state.model.rows[rowIdx].keys[keyIdx];
    clearNode(els.lensGrid);

    els.lensTitle.textContent = mode === "reverse"
      ? "Hold a populated slot to drag out"
      : mode === "edit"
        ? "R" + (rowIdx + 1) + " C" + (keyIdx + 1) + " Slots"
        : "Drop into 3x3 Slot";
    els.lensHint.textContent = mode === "reverse"
      ? "Hold any filled slot (260ms) to lift & move or remove"
      : mode === "edit"
        ? "Tap slot to clear, or hold filled slot to drag out"
        : "Nearest slot snaps automatically — release to place";
    els.lensClose.classList.toggle("hidden", mode !== "edit");

    DIRS.forEach(function (dir) {
      var val = keyObj.slots[dir] || "";
      var cell = document.createElement("div");
      cell.className = "lens-cell" + (val ? " lens-cell-populated" : "");
      cell.setAttribute("data-dir", dir);

      var dLbl = document.createElement("span");
      dLbl.className = "lens-dir";
      dLbl.textContent = dir;

      var vLbl = document.createElement("span");
      vLbl.className = "lens-val";
      vLbl.textContent = val ? globalDisplayLabel(val) : "·";

      cell.appendChild(dLbl);
      cell.appendChild(vLbl);

      if (mode === "edit") {
        attachEditLensCellHandlers(cell, rowIdx, keyIdx, dir, val);
      }

      els.lensGrid.appendChild(cell);
    });

    els.dropLens.classList.remove("hidden");

    // Position lens cleanly centered near anchor key, clamped inside viewport.
    var rect = anchorEl.getBoundingClientRect();
    lens.anchorRect = {
      left: rect.left,
      right: rect.right,
      top: rect.top,
      bottom: rect.bottom
    };
    var lensW = els.dropLens.offsetWidth || 210;
    var lensH = els.dropLens.offsetHeight || 195;
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var left = Math.max(8, Math.min(vw - lensW - 8, rect.left + rect.width / 2 - lensW / 2));
    var top = rect.top - lensH - 6;
    if (top < 8) {
      top = Math.min(vh - lensH - 8, rect.bottom + 6);
    }
    if (top < 8) {
      top = Math.max(8, Math.min(vh - lensH - 8, rect.top + rect.height / 2 - lensH / 2));
    }
    els.dropLens.style.left = Math.round(left) + "px";
    els.dropLens.style.top = Math.round(top) + "px";
  }

  function closeLens(recordCooldown) {
    if (lens.extractTimer) {
      clearTimeout(lens.extractTimer);
      lens.extractTimer = null;
    }
    if (recordCooldown && lens.rowIdx >= 0 && lens.keyIdx >= 0) {
      lens.closedCooldown = {
        rowIdx: lens.rowIdx,
        keyIdx: lens.keyIdx,
        until: Date.now() + LENS_REOPEN_COOLDOWN_MS
      };
    }
    lens.extractDir = null;
    lens.open = false;
    lens.activeDir = null;
    lens.anchorRect = null;
    els.dropLens.classList.add("hidden");
  }

  function isPointInRectExpanded(x, y, rect, pad) {
    if (!rect) return false;
    return (
      x >= rect.left - pad &&
      x <= rect.right + pad &&
      y >= rect.top - pad &&
      y <= rect.bottom + pad
    );
  }

  function isPointInLensKeepOpenZone(x, y) {
    var lensRect = els.dropLens.getBoundingClientRect();
    return (
      isPointInRectExpanded(x, y, lensRect, LENS_CUSHION_PX) ||
      isPointInRectExpanded(x, y, lens.anchorRect, ANCHOR_CUSHION_PX)
    );
  }

  function findNearestLensDir(x, y, allowOutsideLens) {
    var lensRect = els.dropLens.getBoundingClientRect();
    if (!allowOutsideLens && !isPointInRectExpanded(x, y, lensRect, LENS_CUSHION_PX)) {
      return null;
    }
    var cells = els.lensGrid.querySelectorAll(".lens-cell");
    var bestDir = null;
    var bestDist = Infinity;
    for (var i = 0; i < cells.length; i++) {
      var cr = cells[i].getBoundingClientRect();
      var cx = cr.left + cr.width / 2;
      var cy = cr.top + cr.height / 2;
      var d = Math.hypot(x - cx, y - cy);
      if (d < bestDist) {
        bestDist = d;
        bestDir = cells[i].getAttribute("data-dir");
      }
      cells[i].classList.remove("lens-cell-active");
    }
    if (bestDir) {
      var match = els.lensGrid.querySelector('[data-dir="' + bestDir + '"]');
      if (match) match.classList.add("lens-cell-active");
    }
    return bestDir;
  }

  function attachEditLensCellHandlers(cell, rowIdx, keyIdx, dir, val) {
    var timer = null;
    var moved = false;
    var sx = 0;
    var sy = 0;
    cell.addEventListener("pointerdown", function (ev) {
      ev.stopPropagation();
      sx = ev.clientX;
      sy = ev.clientY;
      moved = false;
      if (val) {
        cell.classList.add("lens-cell-arming");
        timer = setTimeout(function () {
          timer = null;
          cell.classList.remove("lens-cell-arming");
          closeLens();
          startGhostDrag("reverse", val, ev.clientX, ev.clientY, { rowIdx: rowIdx, keyIdx: keyIdx, dir: dir }, null);
        }, SUBSLOT_EXTRACT_MS);
      }
    });
    cell.addEventListener("pointermove", function (ev) {
      if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > MOVE_SLOP_PX) {
        moved = true;
        if (timer) {
          clearTimeout(timer);
          timer = null;
          cell.classList.remove("lens-cell-arming");
        }
      }
    });
    cell.addEventListener("pointerup", function () {
      if (timer) {
        clearTimeout(timer);
        timer = null;
        cell.classList.remove("lens-cell-arming");
      }
      if (!moved && !drag.active && val) {
        pushUndo();
        delete state.model.rows[rowIdx].keys[keyIdx].slots[dir];
        closeLens();
        renderAll();
        setStatus("Cleared '" + val + "' from " + dir + " slot.", "ok");
      }
    });
    cell.addEventListener("pointercancel", function () {
      if (timer) {
        clearTimeout(timer);
        timer = null;
        cell.classList.remove("lens-cell-arming");
      }
    });
  }

  function attachSourcePointerHandlers(chip, item) {
    var holdTimer = null;
    var startX = 0;
    var startY = 0;
    var movedBeforeHold = false;

    chip.addEventListener("pointerdown", function (ev) {
      if (ev.button !== undefined && ev.button !== 0) return;
      startX = ev.clientX;
      startY = ev.clientY;
      movedBeforeHold = false;
      if (holdTimer) clearTimeout(holdTimer);
      holdTimer = setTimeout(function () {
        holdTimer = null;
        if (!movedBeforeHold) {
          showKeyInfo(item);
          var tok = effectiveDragToken(item.token);
          startGhostDrag("clone", tok, startX, startY, null, chip);
        }
      }, SOURCE_HOLD_MS);
    });

    chip.addEventListener("pointermove", function (ev) {
      if (holdTimer && Math.hypot(ev.clientX - startX, ev.clientY - startY) > MOVE_SLOP_PX) {
        movedBeforeHold = true;
        clearTimeout(holdTimer);
        holdTimer = null;
      }
    });

    chip.addEventListener("pointerup", function () {
      if (holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = null;
        if (!movedBeforeHold && !drag.active) {
          var prev = els.catalogGrid.querySelector(".source-selected");
          if (prev) prev.classList.remove("source-selected");
          chip.classList.add("source-selected");
          showKeyInfo(item);
        }
      }
    });

    chip.addEventListener("pointercancel", function () {
      if (holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = null;
      }
    });
  }

  function attachCanvasKeyPointerHandlers(keyEl, rowIdx, keyIdx) {
    var holdTimer = null;
    var sx = 0;
    var sy = 0;
    var moved = false;

    keyEl.addEventListener("pointerdown", function (ev) {
      if (drag.active) return;
      if (ev.button !== undefined && ev.button !== 0) return;
      sx = ev.clientX;
      sy = ev.clientY;
      moved = false;
      keyEl.classList.add("hover-arming");
      holdTimer = setTimeout(function () {
        holdTimer = null;
        keyEl.classList.remove("hover-arming");
        openLens(rowIdx, keyIdx, keyEl, "reverse");
      }, LENS_DELAY_MS);
    });

    keyEl.addEventListener("pointermove", function (ev) {
      if (holdTimer && Math.hypot(ev.clientX - sx, ev.clientY - sy) > MOVE_SLOP_PX) {
        moved = true;
        clearTimeout(holdTimer);
        holdTimer = null;
        keyEl.classList.remove("hover-arming");
      }
    });

    keyEl.addEventListener("pointerup", function () {
      if (holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = null;
        keyEl.classList.remove("hover-arming");
        if (!moved && !lens.open && !drag.active) {
          if (state.multiSelect) {
            toggleKeyInSelection(rowIdx, keyIdx);
          } else {
            setSingleSelection(rowIdx, keyIdx);
          }
          updateSelectionClasses();
          renderInspector();
        }
      }
    });

    keyEl.addEventListener("pointercancel", function () {
      if (holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = null;
      }
      keyEl.classList.remove("hover-arming");
    });
  }

  function findElementUnderPoint(x, y, selector) {
    var nodes = els.keyboardFrame.querySelectorAll(selector);
    for (var i = 0; i < nodes.length; i++) {
      var r = nodes[i].getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
        return nodes[i];
      }
    }
    return null;
  }

  function isPointInCatalog(x, y) {
    var r = els.catalogPanel.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }

  function handleGlobalPointerMove(ev) {
    pointerPos.x = ev.clientX;
    pointerPos.y = ev.clientY;
    if (lens.open && lens.mode === "reverse" && !drag.active) {
      var dir = findNearestLensDir(ev.clientX, ev.clientY);
      if (dir !== lens.extractDir) {
        if (lens.extractTimer) {
          clearTimeout(lens.extractTimer);
          lens.extractTimer = null;
        }
        var oldArm = els.lensGrid.querySelector(".lens-cell-arming");
        if (oldArm) oldArm.classList.remove("lens-cell-arming");
        lens.extractDir = dir;
        if (dir) {
          var keyObj = state.model.rows[lens.rowIdx].keys[lens.keyIdx];
          var val = keyObj.slots[dir] || "";
          if (val) {
            var cell = els.lensGrid.querySelector('[data-dir="' + dir + '"]');
            if (cell) cell.classList.add("lens-cell-arming");
            lens.extractTimer = setTimeout(function () {
              lens.extractTimer = null;
              if (cell) cell.classList.remove("lens-cell-arming");
              var rIdx = lens.rowIdx;
              var kIdx = lens.keyIdx;
              closeLens();
              startGhostDrag("reverse", val, pointerPos.x, pointerPos.y, { rowIdx: rIdx, keyIdx: kIdx, dir: dir }, null);
            }, SUBSLOT_EXTRACT_MS);
          }
        }
      }
      return;
    }

    if (!drag.active) return;

    drag.x = ev.clientX;
    drag.y = ev.clientY;
    updateGhostPosition(drag.x, drag.y);

    // 1. If 3x3 drop lens is already open, keep it open across BOTH lens rect and anchor key rect
    // to eliminate pop-up/pop-down jitter near key edges.
    if (lens.open && lens.mode === "drop") {
      if (isPointInLensKeepOpenZone(drag.x, drag.y)) {
        lens.activeDir = findNearestLensDir(drag.x, drag.y, true);
        return;
      }
      closeLens(true);
      return;
    }

    // 2. If over Source Palette, cancel/remove zone takes priority.
    if (isPointInCatalog(drag.x, drag.y)) {
      clearHoverKeyTimer();
      clearActiveGutter();
      return;
    }

    // 3. Check 2D gutters & corner arms first (explicit border zones).
    var gutterEl = findElementUnderPoint(drag.x, drag.y, ".key-gutter, .row-gutter, .corner-arm");
    if (gutterEl) {
      clearHoverKeyTimer();
      if (drag.activeGutter !== gutterEl) {
        clearActiveGutter();
        drag.activeGutter = gutterEl;
        gutterEl.classList.add("gutter-active");
      }
      return;
    }
    clearActiveGutter();

    // 4. Check placed canvas key -> 320ms hover timer opens 3x3 drop lens!
    var keyEl = findElementUnderPoint(drag.x, drag.y, ".canvas-key");
    if (keyEl) {
      var rIdx = parseInt(keyEl.getAttribute("data-row-idx"), 10);
      var kIdx = parseInt(keyEl.getAttribute("data-key-idx"), 10);
      if (
        lens.closedCooldown &&
        lens.closedCooldown.rowIdx === rIdx &&
        lens.closedCooldown.keyIdx === kIdx &&
        Date.now() < lens.closedCooldown.until
      ) {
        return;
      }
      if (!drag.hoverKeyCoords || drag.hoverKeyCoords.rowIdx !== rIdx || drag.hoverKeyCoords.keyIdx !== kIdx) {
        clearHoverKeyTimer();
        drag.hoverKeyCoords = { rowIdx: rIdx, keyIdx: kIdx };
        keyEl.classList.add("hover-arming");
        drag.hoverKeyTimer = setTimeout(function () {
          drag.hoverKeyTimer = null;
          keyEl.classList.remove("hover-arming");
          if (drag.active) {
            openLens(rIdx, kIdx, keyEl, "drop");
            lens.activeDir = findNearestLensDir(drag.x, drag.y, true);
          }
        }, LENS_DELAY_MS);
      }
    } else {
      clearHoverKeyTimer();
    }
  }

  function finishDragCleanup() {
    clearHoverKeyTimer();
    clearActiveGutter();
    if (drag.sourceEl) {
      drag.sourceEl.classList.remove("source-dragging");
      drag.sourceEl = null;
    }
    drag.active = false;
    drag.lastDragEndMs = Date.now();
    drag.origin = null;
    els.dragGhost.classList.add("hidden");
    els.catalogPanel.classList.remove("palette-remove-target", "palette-cancel-target");
    document.body.classList.remove("is-dragging");
  }

  function applyDropToSlot(rowIdx, keyIdx, dir) {
    var origin = drag.origin;
    if (
      drag.mode === "reverse" &&
      origin &&
      origin.rowIdx === rowIdx &&
      origin.keyIdx === keyIdx &&
      origin.dir === dir
    ) {
      setStatus("Cancelled move.", "info");
      return;
    }
    pushUndo();
    if (drag.mode === "reverse" && origin) {
      delete state.model.rows[origin.rowIdx].keys[origin.keyIdx].slots[origin.dir];
    }
    state.model.rows[rowIdx].keys[keyIdx].slots[dir] = drag.token;
    setSingleSelection(rowIdx, keyIdx);
    renderAll();
    setStatus("Placed '" + drag.token + "' in R" + (rowIdx + 1) + " C" + (keyIdx + 1) + " (" + dir + ").", "ok");
  }

  function applyDropToGutter(gutterEl) {
    var gType = gutterEl.getAttribute("data-gutter-type");
    var origin = drag.origin;
    pushUndo();
    if (drag.mode === "reverse" && origin) {
      delete state.model.rows[origin.rowIdx].keys[origin.keyIdx].slots[origin.dir];
    }

    var newKey = {
      slots: { c: drag.token },
      width: "",
      shift: "",
      role: "normal",
      indication: "",
      anticircle: ""
    };

    if (gType === "row") {
      var insertRow = parseInt(gutterEl.getAttribute("data-row-insert"), 10);
      state.model.rows.splice(insertRow, 0, { height: "", shift: "", scale: "", keys: [newKey] });
      setSingleSelection(insertRow, 0);
      setStatus("Inserted new row #" + (insertRow + 1) + " with '" + drag.token + "'.", "ok");
    } else if (gType === "key") {
      var rIdx = parseInt(gutterEl.getAttribute("data-row-idx"), 10);
      var kInsert = parseInt(gutterEl.getAttribute("data-key-insert"), 10);
      state.model.rows[rIdx].keys.splice(kInsert, 0, newKey);
      setSingleSelection(rIdx, kInsert);
      setStatus("Inserted '" + drag.token + "' in Row " + (rIdx + 1) + ".", "ok");
    } else if (gType === "corner-key") {
      var crIdx = parseInt(gutterEl.getAttribute("data-row-idx"), 10);
      var side = gutterEl.getAttribute("data-key-side");
      var targetRow = state.model.rows[crIdx];
      var cInsert = side === "left" ? 0 : targetRow.keys.length;
      targetRow.keys.splice(cInsert, 0, newKey);
      setSingleSelection(crIdx, cInsert);
      setStatus("Expanded Row " + (crIdx + 1) + " (" + side + ") with '" + drag.token + "'.", "ok");
    }
    renderAll();
  }

  function handleGlobalPointerUp(ev) {
    if (lens.open && lens.mode === "reverse" && !drag.active) {
      closeLens();
      return;
    }
    if (!drag.active) return;

    var x = ev.clientX;
    var y = ev.clientY;

    if (lens.open && lens.mode === "drop") {
      var dir = findNearestLensDir(x, y, true) || lens.activeDir;
      var lr = lens.rowIdx;
      var lk = lens.keyIdx;
      closeLens(false);
      if (dir) {
        applyDropToSlot(lr, lk, dir);
        finishDragCleanup();
        return;
      }
    }

    if (isPointInCatalog(x, y)) {
      if (drag.mode === "reverse" && drag.origin) {
        pushUndo();
        delete state.model.rows[drag.origin.rowIdx].keys[drag.origin.keyIdx].slots[drag.origin.dir];
        renderAll();
        setStatus("Removed '" + drag.token + "' from key.", "ok");
      } else {
        setStatus("Drag cancelled.", "info");
      }
      finishDragCleanup();
      return;
    }

    if (drag.activeGutter) {
      var gEl = drag.activeGutter;
      finishDragCleanup();
      applyDropToGutter(gEl);
      return;
    }

    var keyEl = findElementUnderPoint(x, y, ".canvas-key");
    if (keyEl) {
      var rIdx = parseInt(keyEl.getAttribute("data-row-idx"), 10);
      var kIdx = parseInt(keyEl.getAttribute("data-key-idx"), 10);
      applyDropToSlot(rIdx, kIdx, "c");
      finishDragCleanup();
      return;
    }

    setStatus("Drop outside target — cancelled.", "info");
    finishDragCleanup();
  }

  // --- Host Bridge Integration & UI Wiring ---

  function hasBridge() {
    return typeof window.AndroidBridge !== "undefined" && window.AndroidBridge !== null;
  }

  function validateWithHost(xml) {
    if (!hasBridge()) {
      parseXmlToModel(xml);
      return { ok: true };
    }
    var raw = window.AndroidBridge.validateXml(xml);
    return JSON.parse(raw);
  }

  function saveToApp() {
    var xml = serializeModelToXml(state.model);
    if (!hasBridge()) {
      setStatus("Preview mode: XML generated (" + xml.length + " bytes).", "ok");
      return;
    }
    var raw = window.AndroidBridge.saveLayout(xml);
    var res = JSON.parse(raw);
    if (res.ok) {
      setStatus("Saved '" + (res.name || state.model.name) + "' as Layout #" + (res.index + 1) + ". Tap 'Test IME' to try it.", "ok");
    } else {
      setStatus("Save error: " + res.error, "err");
    }
  }

  function loadXmlIntoEditor(xmlText, recordUndo, label) {
    var parsed = parseXmlToModel(xmlText);
    if (recordUndo && state.model) {
      pushUndo();
    }
    state.model = parsed;
    state.selected = null;
    state.selectedKeys = [];
    state.multiSelect = false;
    closeLens(false);
    renderAll();
    if (label) {
      setStatus(label, "ok");
    }
  }

  // --- Select & Move Keys Engine (cluster-safe, single undo per operation) ---

  function rebuildSelectionFromRefs(rowKeyPairs) {
    var out = [];
    var rows = state.model.rows;
    for (var i = 0; i < rowKeyPairs.length; i++) {
      var pair = rowKeyPairs[i];
      var rIdx = rows.indexOf(pair.rowObj);
      if (rIdx === -1) continue;
      var kIdx = rows[rIdx].keys.indexOf(pair.keyObj);
      if (kIdx === -1) continue;
      out.push({ rowIdx: rIdx, keyIdx: kIdx });
    }
    state.selectedKeys = out;
    state.selected = out.length > 0 ? { rowIdx: out[0].rowIdx, keyIdx: out[0].keyIdx } : null;
    normalizeSelection();
  }

  function groupSelectionByRow() {
    var byRow = {};
    state.selectedKeys.forEach(function (sel) {
      if (!byRow[sel.rowIdx]) byRow[sel.rowIdx] = [];
      byRow[sel.rowIdx].push(sel.keyIdx);
    });
    Object.keys(byRow).forEach(function (rk) {
      byRow[rk].sort(function (a, b) { return a - b; });
    });
    return byRow;
  }

  function selectColumnFromPrimary() {
    if (!state.selected) return;
    var col = state.selected.keyIdx;
    var next = [];
    for (var r = 0; r < state.model.rows.length; r++) {
      if (state.model.rows[r].keys[col]) {
        next.push({ rowIdx: r, keyIdx: col });
      }
    }
    if (next.length === 0) return;
    state.multiSelect = true;
    state.selectedKeys = next;
    normalizeSelection();
    updateSelectionClasses();
    renderInspector();
    setStatus("Selected column C" + (col + 1) + " (" + state.selectedKeys.length + " keys). Tap extra keys to add/remove, then move.", "info");
  }

  function moveSelectionHorizontal(delta) {
    normalizeSelection();
    if (state.selectedKeys.length === 0) return;
    var byRow = groupSelectionByRow();
    var rowKeys = Object.keys(byRow);
    var refs = [];
    var canMoveAny = false;

    rowKeys.forEach(function (rk) {
      var rIdx = parseInt(rk, 10);
      var row = state.model.rows[rIdx];
      var selSet = {};
      byRow[rk].forEach(function (k) { selSet[k] = true; });
      if (delta < 0) {
        for (var k = 1; k < row.keys.length; k++) {
          if (selSet[k] && !selSet[k - 1]) { canMoveAny = true; break; }
        }
      } else {
        for (var k2 = row.keys.length - 2; k2 >= 0; k2--) {
          if (selSet[k2] && !selSet[k2 + 1]) { canMoveAny = true; break; }
        }
      }
    });

    if (!canMoveAny) {
      setStatus("Selected key(s) already at the " + (delta < 0 ? "left" : "right") + " edge.", "info");
      return;
    }

    pushUndo();
    rowKeys.forEach(function (rk) {
      var rIdx = parseInt(rk, 10);
      var row = state.model.rows[rIdx];
      var keys = row.keys;
      var selSet = {};
      byRow[rk].forEach(function (k) { selSet[k] = true; });

      var movedObjects = [];
      byRow[rk].forEach(function (k) { movedObjects.push(keys[k]); });

      if (delta < 0) {
        for (var i = 1; i < keys.length; i++) {
          if (selSet[i] && !selSet[i - 1]) {
            var tmp = keys[i - 1];
            keys[i - 1] = keys[i];
            keys[i] = tmp;
            selSet[i - 1] = true;
            delete selSet[i];
          }
        }
      } else {
        for (var j = keys.length - 2; j >= 0; j--) {
          if (selSet[j] && !selSet[j + 1]) {
            var tmp2 = keys[j + 1];
            keys[j + 1] = keys[j];
            keys[j] = tmp2;
            selSet[j + 1] = true;
            delete selSet[j];
          }
        }
      }

      movedObjects.forEach(function (kObj) {
        refs.push({ rowObj: row, keyObj: kObj });
      });
    });

    rebuildSelectionFromRefs(refs);
    renderCanvas();
    renderInspector();
    setStatus("Moved " + state.selectedKeys.length + " key(s) " + (delta < 0 ? "left" : "right") + ".", "ok");
  }

  function moveSelectionToEdge(edge) {
    normalizeSelection();
    if (state.selectedKeys.length === 0) return;
    var byRow = groupSelectionByRow();
    var rowKeys = Object.keys(byRow);
    var willChange = false;

    rowKeys.forEach(function (rk) {
      var rIdx = parseInt(rk, 10);
      var keys = state.model.rows[rIdx].keys;
      var idxs = byRow[rk];
      if (edge === "left") {
        for (var i = 0; i < idxs.length; i++) {
          if (idxs[i] !== i) { willChange = true; break; }
        }
      } else {
        var offset = keys.length - idxs.length;
        for (var j = 0; j < idxs.length; j++) {
          if (idxs[j] !== offset + j) { willChange = true; break; }
        }
      }
    });

    if (!willChange) {
      setStatus("Selected key(s) already aligned to the " + edge + " edge.", "info");
      return;
    }

    pushUndo();
    var refs = [];
    rowKeys.forEach(function (rk) {
      var rIdx = parseInt(rk, 10);
      var row = state.model.rows[rIdx];
      var selSet = {};
      byRow[rk].forEach(function (k) { selSet[k] = true; });
      var moving = [];
      var staying = [];
      for (var i = 0; i < row.keys.length; i++) {
        if (selSet[i]) moving.push(row.keys[i]);
        else staying.push(row.keys[i]);
      }
      row.keys = edge === "left" ? moving.concat(staying) : staying.concat(moving);
      moving.forEach(function (kObj) {
        refs.push({ rowObj: row, keyObj: kObj });
      });
    });

    rebuildSelectionFromRefs(refs);
    renderCanvas();
    renderInspector();
    setStatus("Moved " + state.selectedKeys.length + " key(s) to the " + edge + " edge.", "ok");
  }

  function moveSelectionVertical(delta) {
    normalizeSelection();
    if (state.selectedKeys.length === 0) return;
    var rows = state.model.rows;
    for (var i = 0; i < state.selectedKeys.length; i++) {
      var targetR = state.selectedKeys[i].rowIdx + delta;
      if (targetR < 0 || targetR >= rows.length) {
        setStatus("Cannot move selected key(s) " + (delta < 0 ? "above Row 1." : "below the last row."), "info");
        return;
      }
    }

    var byRow = groupSelectionByRow();
    var rowIndices = Object.keys(byRow).map(function (s) { return parseInt(s, 10); });
    rowIndices.sort(function (a, b) { return delta < 0 ? a - b : b - a; });

    pushUndo();
    var plan = rowIndices.map(function (rIdx) {
      var srcRow = rows[rIdx];
      var dstRow = rows[rIdx + delta];
      var idxs = byRow[String(rIdx)];
      var items = idxs.map(function (kIdx) {
        return { keyObj: srcRow.keys[kIdx], origIdx: kIdx };
      });
      return { srcRow: srcRow, dstRow: dstRow, idxs: idxs, items: items };
    });

    // Remove moving keys from source rows first (descending index inside each row).
    plan.forEach(function (p) {
      for (var m = p.idxs.length - 1; m >= 0; m--) {
        p.srcRow.keys.splice(p.idxs[m], 1);
      }
    });

    // Insert into target rows preserving order and near original column index.
    var refs = [];
    plan.forEach(function (p) {
      var insertBase = Math.min(p.items[0].origIdx, p.dstRow.keys.length);
      var keyObjs = p.items.map(function (it) { return it.keyObj; });
      Array.prototype.splice.apply(p.dstRow.keys, [insertBase, 0].concat(keyObjs));
      keyObjs.forEach(function (kObj) {
        refs.push({ rowObj: p.dstRow, keyObj: kObj });
      });
    });

    // Drop any rows emptied by the move.
    state.model.rows = state.model.rows.filter(function (row) {
      return row.keys.length > 0;
    });

    rebuildSelectionFromRefs(refs);
    renderCanvas();
    renderInspector();
    setStatus("Moved " + state.selectedKeys.length + " key(s) " + (delta < 0 ? "up" : "down") + " one row.", "ok");
  }

  function deleteSelectedKeys() {
    normalizeSelection();
    if (state.selectedKeys.length === 0) return;
    var totalKeys = 0;
    state.model.rows.forEach(function (row) { totalKeys += row.keys.length; });
    if (state.selectedKeys.length >= totalKeys) {
      setStatus("Cannot delete every key — at least one key must remain.", "err");
      return;
    }
    var count = state.selectedKeys.length;
    pushUndo();
    var byRow = groupSelectionByRow();
    Object.keys(byRow)
      .map(function (s) { return parseInt(s, 10); })
      .sort(function (a, b) { return b - a; })
      .forEach(function (rIdx) {
        var idxs = byRow[String(rIdx)];
        for (var i = idxs.length - 1; i >= 0; i--) {
          state.model.rows[rIdx].keys.splice(idxs[i], 1);
        }
        if (state.model.rows[rIdx].keys.length === 0) {
          state.model.rows.splice(rIdx, 1);
        }
      });
    state.selected = null;
    state.selectedKeys = [];
    state.multiSelect = false;
    renderAll();
    setStatus("Deleted " + count + (count === 1 ? " key." : " keys."), "ok");
  }

  function bindBufferedUndoInput(inputEl, onApply) {
    var sessionSnapshot = null;
    var sessionDirty = false;
    inputEl.addEventListener("focus", function () {
      sessionSnapshot = cloneModel(state.model);
      sessionDirty = false;
    });
    inputEl.addEventListener("input", function () {
      if (sessionSnapshot === null) {
        sessionSnapshot = cloneModel(state.model);
      }
      if (onApply(inputEl.value, false)) {
        sessionDirty = true;
      }
    });
    inputEl.addEventListener("change", function () {
      if (sessionSnapshot === null) {
        sessionSnapshot = cloneModel(state.model);
      }
      if (onApply(inputEl.value, true)) {
        sessionDirty = true;
      }
      if (sessionDirty && sessionSnapshot) {
        state.undoStack.push(sessionSnapshot);
        if (state.undoStack.length > MAX_UNDO) {
          state.undoStack.shift();
        }
        state.redoStack.length = 0;
        updateUndoButtons();
      }
      sessionSnapshot = null;
      sessionDirty = false;
    });
    inputEl.addEventListener("blur", function () {
      if (sessionDirty && sessionSnapshot) {
        state.undoStack.push(sessionSnapshot);
        if (state.undoStack.length > MAX_UNDO) {
          state.undoStack.shift();
        }
        state.redoStack.length = 0;
        updateUndoButtons();
      }
      sessionSnapshot = null;
      sessionDirty = false;
    });
  }

  function wireControls() {
    els.btnClose.addEventListener("click", function () {
      if (hasBridge()) window.AndroidBridge.closeEditor();
    });
    els.btnUndo.addEventListener("click", undo);
    els.btnRedo.addEventListener("click", redo);
    els.btnTest.addEventListener("click", function () {
      if (hasBridge()) {
        window.AndroidBridge.toggleTestInput();
      } else {
        var active = document.body.classList.toggle("test-mode");
        setStatus(
          active
            ? "Compact Try-It-Out layout enabled (live IME box available in the Android app)."
            : "Exited Try-It-Out layout.",
          "info"
        );
      }
    });
    els.btnSave.addEventListener("click", saveToApp);

    els.btnImportXml.addEventListener("click", function () {
      if (hasBridge()) window.AndroidBridge.requestImportXml();
      else els.btnXml.click();
    });
    els.btnExportXml.addEventListener("click", function () {
      var xml = serializeModelToXml(state.model);
      if (hasBridge()) window.AndroidBridge.requestExportXml(xml);
      else els.btnXml.click();
    });

    bindBufferedUndoInput(els.metaName, function (val, isCommit) {
      var next = isCommit ? val.trim() : val;
      if (state.model.name === next) return false;
      state.model.name = next;
      return true;
    });
    bindBufferedUndoInput(els.metaWidth, function (val, isCommit) {
      var trimmed = val.trim();
      var clamped = trimmed ? clampNumber(trimmed, MIN_KB_WIDTH, MAX_KB_WIDTH) : null;
      var next = clamped !== null ? formatClamped(clamped) : "";
      if (isCommit && trimmed && clamped === null) {
        els.metaWidth.value = state.model.width || "";
        setStatus("Keyboard width must be a number between " + MIN_KB_WIDTH + " and " + MAX_KB_WIDTH + ".", "err");
        return false;
      }
      if (isCommit && next !== trimmed) {
        els.metaWidth.value = next;
      }
      if (trimmed && clamped === null) return false;
      if (state.model.width === next) return false;
      state.model.width = next;
      return true;
    });
    els.metaScript.addEventListener("change", function () {
      pushUndo();
      state.model.script = els.metaScript.value;
    });
    els.metaBottomRow.addEventListener("change", function () {
      pushUndo();
      state.model.bottom_row = els.metaBottomRow.checked;
    });
    els.metaEmbeddedNum.addEventListener("change", function () {
      pushUndo();
      state.model.embedded_number_row = els.metaEmbeddedNum.checked;
    });
    els.metaLocaleExtra.addEventListener("change", function () {
      pushUndo();
      state.model.locale_extra_keys = els.metaLocaleExtra.checked;
    });

    els.presetSelect.addEventListener("change", function () {
      var val = els.presetSelect.value;
      els.presetSelect.value = "";
      if (!val) return;
      if (val.indexOf("active:") === 0) {
        if (!hasBridge() || typeof window.AndroidBridge.getActiveKeyboardXml !== "function") {
          setStatus("Copy from active keyboards is available in the Android app.", "err");
          return;
        }
        var idx = parseInt(val.slice("active:".length), 10);
        if (isNaN(idx)) return;
        try {
          var raw = window.AndroidBridge.getActiveKeyboardXml(idx);
          var res = JSON.parse(raw);
          if (!res || !res.ok || !res.xml) {
            setStatus((res && res.error) ? res.error : "Could not copy active keyboard.", "err");
            return;
          }
          loadXmlIntoEditor(res.xml, true, "Copied from active keyboard: " + (res.label || ("#" + (idx + 1))) + ".");
        } catch (e) {
          setStatus("Could not copy active keyboard: " + e.message, "err");
        }
        return;
      }
      if (!window.LayoutCatalog.PRESETS[val]) return;
      loadXmlIntoEditor(window.LayoutCatalog.PRESETS[val], true, "Loaded preset: " + val + ".");
    });

    els.locToggle.addEventListener("change", function () {
      state.locPrefix = els.locToggle.checked;
    });

    // Inspector fields (O(1) in-place DOM patching prevents WebView layout hangs & focus loss)
    bindBufferedUndoInput(els.inspWidth, function (val, isCommit) {
      if (!state.selected) return false;
      var keyObj = state.model.rows[state.selected.rowIdx].keys[state.selected.keyIdx];
      var trimmed = val.trim();
      if (!trimmed) {
        if (!isCommit) return false;
        if (keyObj.width === "") return false;
        keyObj.width = "";
        els.inspWidth.value = "1";
        patchSelectedKeyDom();
        return true;
      }
      var clamped = clampNumber(trimmed, MIN_KEY_WIDTH, MAX_KEY_WIDTH);
      if (clamped === null) {
        if (isCommit) {
          els.inspWidth.value = keyObj.width || "1";
          setStatus("Key width must be between " + MIN_KEY_WIDTH + " and " + MAX_KEY_WIDTH + ".", "err");
        }
        return false;
      }
      var next = clamped === 1 ? "" : formatClamped(clamped);
      if (isCommit) {
        els.inspWidth.value = formatClamped(clamped);
      }
      if (keyObj.width === next) return false;
      keyObj.width = next;
      patchSelectedKeyDom();
      return true;
    });
    bindBufferedUndoInput(els.inspShift, function (val, isCommit) {
      if (!state.selected) return false;
      var keyObj = state.model.rows[state.selected.rowIdx].keys[state.selected.keyIdx];
      var trimmed = val.trim();
      if (!trimmed) {
        if (!isCommit) return false;
        if (keyObj.shift === "") return false;
        keyObj.shift = "";
        els.inspShift.value = "0";
        patchSelectedKeyDom();
        return true;
      }
      var clamped = clampNumber(trimmed, 0, MAX_KEY_SHIFT);
      if (clamped === null) {
        if (isCommit) {
          els.inspShift.value = keyObj.shift || "0";
          setStatus("Key shift must be between 0 and " + MAX_KEY_SHIFT + ".", "err");
        }
        return false;
      }
      var next = clamped === 0 ? "" : formatClamped(clamped);
      if (isCommit) {
        els.inspShift.value = formatClamped(clamped);
      }
      if (keyObj.shift === next) return false;
      keyObj.shift = next;
      patchSelectedKeyDom();
      return true;
    });
    els.inspRole.addEventListener("change", function () {
      if (!state.selected) return;
      pushUndo();
      state.model.rows[state.selected.rowIdx].keys[state.selected.keyIdx].role = els.inspRole.value;
      patchSelectedKeyDom();
    });
    bindBufferedUndoInput(els.inspIndication, function (val, isCommit) {
      if (!state.selected) return false;
      var keyObj = state.model.rows[state.selected.rowIdx].keys[state.selected.keyIdx];
      var next = isCommit ? val.trim() : val;
      if (keyObj.indication === next) return false;
      keyObj.indication = next;
      return true;
    });
    bindBufferedUndoInput(els.inspAnticircle, function (val, isCommit) {
      if (!state.selected) return false;
      var keyObj = state.model.rows[state.selected.rowIdx].keys[state.selected.keyIdx];
      var next = isCommit ? val.trim() : val;
      if (keyObj.anticircle === next) return false;
      keyObj.anticircle = next;
      return true;
    });

    // Multi-select & cluster move buttons
    function toggleMultiSelectMode() {
      state.multiSelect = !state.multiSelect;
      if (state.multiSelect) {
        setStatus("Multi-select ON — tap keys to add/remove them, then use |< ← ↑ ↓ → >| to move.", "info");
      } else if (state.selectedKeys.length > 1) {
        var keep = state.selected || state.selectedKeys[0];
        setSingleSelection(keep.rowIdx, keep.keyIdx);
      }
      updateSelectionClasses();
      renderInspector();
    }
    els.inspEmptyMulti.addEventListener("click", toggleMultiSelectMode);
    els.btnMultiSelect.addEventListener("click", toggleMultiSelectMode);
    els.btnSelCol.addEventListener("click", selectColumnFromPrimary);
    els.btnMoveStart.addEventListener("click", function () { moveSelectionToEdge("left"); });
    els.btnMoveLeft.addEventListener("click", function () { moveSelectionHorizontal(-1); });
    els.btnMoveUp.addEventListener("click", function () { moveSelectionVertical(-1); });
    els.btnMoveDown.addEventListener("click", function () { moveSelectionVertical(1); });
    els.btnMoveRight.addEventListener("click", function () { moveSelectionHorizontal(1); });
    els.btnMoveEnd.addEventListener("click", function () { moveSelectionToEdge("right"); });
    els.btnSelClear.addEventListener("click", clearSelection);

    els.inspOpenLens.addEventListener("click", function () {
      if (!state.selected) return;
      var selEl = els.keyboardFrame.querySelector(
        '.canvas-key[data-row-idx="' + state.selected.rowIdx + '"][data-key-idx="' + state.selected.keyIdx + '"]'
      );
      if (selEl) {
        openLens(state.selected.rowIdx, state.selected.keyIdx, selEl, "edit");
      }
    });

    els.inspDupKey.addEventListener("click", function () {
      if (!state.selected) return;
      pushUndo();
      var r = state.selected.rowIdx;
      var k = state.selected.keyIdx;
      state.model.rows[r].keys.splice(k + 1, 0, {
        slots: {},
        width: "",
        shift: "",
        role: "normal",
        indication: "",
        anticircle: ""
      });
      setSingleSelection(r, k + 1);
      renderAll();
    });

    els.inspDelKey.addEventListener("click", deleteSelectedKeys);

    els.lensClose.addEventListener("click", function () { closeLens(false); });

    // XML Modal
    els.btnXml.addEventListener("click", function () {
      els.xmlTextarea.value = serializeModelToXml(state.model);
      els.xmlError.classList.add("hidden");
      els.xmlModal.classList.remove("hidden");
    });
    els.xmlModalClose.addEventListener("click", function () {
      els.xmlModal.classList.add("hidden");
    });
    els.xmlValidateBtn.addEventListener("click", function () {
      try {
        var res = validateWithHost(els.xmlTextarea.value);
        if (res.ok) {
          els.xmlError.classList.add("hidden");
          setStatus("XML is valid!", "ok");
        } else {
          els.xmlError.textContent = res.error || "Invalid XML.";
          els.xmlError.classList.remove("hidden");
        }
      } catch (e) {
        els.xmlError.textContent = e.message;
        els.xmlError.classList.remove("hidden");
      }
    });
    els.xmlApplyBtn.addEventListener("click", function () {
      try {
        var txt = els.xmlTextarea.value;
        var res = validateWithHost(txt);
        if (!res.ok) {
          els.xmlError.textContent = res.error || "Invalid XML.";
          els.xmlError.classList.remove("hidden");
          return;
        }
        loadXmlIntoEditor(txt, true, "Applied XML to visual canvas.");
        els.xmlModal.classList.add("hidden");
      } catch (e) {
        els.xmlError.textContent = e.message;
        els.xmlError.classList.remove("hidden");
      }
    });

    document.addEventListener("pointerdown", function (ev) {
      pointerPos.x = ev.clientX;
      pointerPos.y = ev.clientY;
    }, true);
    document.addEventListener("pointermove", handleGlobalPointerMove);
    document.addEventListener("pointerup", handleGlobalPointerUp);
    document.addEventListener("pointercancel", function () {
      if (lens.open) closeLens();
      if (drag.active) finishDragCleanup();
    });
    document.addEventListener("touchmove", function (ev) {
      if ((drag.active || (lens.open && lens.mode === "reverse")) && ev.cancelable) {
        ev.preventDefault();
      }
    }, { passive: false });
  }

  window.LayoutMakerHost = {
    onXmlImported: function (xml) {
      try {
        loadXmlIntoEditor(xml, true, "Imported XML layout into editor.");
      } catch (e) {
        setStatus(e.message, "err");
      }
    },
    onTestModeChanged: function (active) {
      document.body.classList.toggle("test-mode", !!active);
    }
  };

  function populateActiveKeyboardsOptionGroup() {
    if (!els.activeKeyboardsGroup) return;
    while (els.activeKeyboardsGroup.firstChild) {
      els.activeKeyboardsGroup.removeChild(els.activeKeyboardsGroup.firstChild);
    }
    if (!hasBridge() || typeof window.AndroidBridge.getActiveKeyboards !== "function") {
      els.activeKeyboardsGroup.hidden = true;
      return;
    }
    try {
      var raw = window.AndroidBridge.getActiveKeyboards();
      var list = JSON.parse(raw || "[]");
      if (!Array.isArray(list) || list.length === 0) {
        els.activeKeyboardsGroup.hidden = true;
        return;
      }
      els.activeKeyboardsGroup.hidden = false;
      for (var i = 0; i < list.length; i++) {
        var item = list[i];
        var opt = document.createElement("option");
        opt.value = "active:" + item.index;
        opt.textContent = "Copy " + (item.label || ("Layout " + (item.index + 1)));
        els.activeKeyboardsGroup.appendChild(opt);
      }
    } catch (_e) {
      els.activeKeyboardsGroup.hidden = true;
    }
  }

  function init() {
    els = {
      btnClose: byId("btn-close"),
      btnUndo: byId("btn-undo"),
      btnRedo: byId("btn-redo"),
      btnTest: byId("btn-test"),
      btnXml: byId("btn-xml"),
      btnSave: byId("btn-save"),
      btnImportXml: byId("btn-import-xml"),
      btnExportXml: byId("btn-export-xml"),
      metaName: byId("meta-name"),
      metaWidth: byId("meta-width"),
      metaScript: byId("meta-script"),
      metaBottomRow: byId("meta-bottom-row"),
      metaEmbeddedNum: byId("meta-embedded-num"),
      metaLocaleExtra: byId("meta-locale-extra"),
      presetSelect: byId("preset-select"),
      activeKeyboardsGroup: byId("active-keyboards-group"),
      statusBar: byId("status-bar"),
      keyboardFrame: byId("keyboard-frame"),
      inspectorEmpty: byId("inspector-empty"),
      inspEmptyMulti: byId("insp-empty-multi"),
      inspectorControls: byId("inspector-controls"),
      inspSingleProps: byId("insp-single-props"),
      btnMultiSelect: byId("btn-multi-select"),
      btnSelCol: byId("btn-sel-col"),
      btnMoveStart: byId("btn-move-start"),
      btnMoveLeft: byId("btn-move-left"),
      btnMoveUp: byId("btn-move-up"),
      btnMoveDown: byId("btn-move-down"),
      btnMoveRight: byId("btn-move-right"),
      btnMoveEnd: byId("btn-move-end"),
      btnSelClear: byId("btn-sel-clear"),
      inspPosLabel: byId("insp-pos-label"),
      inspWidth: byId("insp-width"),
      inspShift: byId("insp-shift"),
      inspRole: byId("insp-role"),
      inspIndication: byId("insp-indication"),
      inspAnticircle: byId("insp-anticircle"),
      inspOpenLens: byId("insp-open-lens"),
      inspDupKey: byId("insp-dup-key"),
      inspDelKey: byId("insp-del-key"),
      catalogPanel: byId("catalog-panel"),
      catalogTabs: byId("catalog-tabs"),
      catalogGrid: byId("catalog-grid"),
      infoGlyph: byId("info-glyph"),
      infoTitle: byId("info-title"),
      infoDesc: byId("info-desc"),
      locToggle: byId("loc-prefix-toggle"),
      dropLens: byId("drop-lens"),
      lensTitle: byId("lens-title"),
      lensGrid: byId("lens-grid"),
      lensHint: byId("lens-hint"),
      lensClose: byId("lens-close"),
      dragGhost: byId("drag-ghost"),
      ghostLabel: byId("ghost-label"),
      ghostToken: byId("ghost-token"),
      xmlModal: byId("xml-modal"),
      xmlTextarea: byId("xml-textarea"),
      xmlError: byId("xml-error"),
      xmlModalClose: byId("xml-modal-close"),
      xmlValidateBtn: byId("xml-validate-btn"),
      xmlApplyBtn: byId("xml-apply-btn")
    };

    renderCatalogTabs();
    renderCatalogGrid();
    wireControls();
    populateActiveKeyboardsOptionGroup();

    var initialXml = window.LayoutCatalog.PRESETS.qwerty;
    if (hasBridge()) {
      try {
        var hostXml = window.AndroidBridge.getInitialXml();
        if (hostXml && hostXml.trim()) {
          initialXml = hostXml;
        }
      } catch (e) {
        setStatus("Could not load initial layout: " + e.message, "err");
      }
    }
    try {
      loadXmlIntoEditor(initialXml, false, null);
    } catch (e) {
      loadXmlIntoEditor(window.LayoutCatalog.PRESETS.qwerty, false, "Loaded fallback QWERTY preset (" + e.message + ").");
    }
    updateUndoButtons();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
