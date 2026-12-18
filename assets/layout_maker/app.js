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
  var MOVE_SLOP_PX = 10;
  var MAX_UNDO = 60;

  var state = {
    model: null,
    undoStack: [],
    redoStack: [],
    activeTab: "letters",
    selected: null, // { rowIdx, keyIdx }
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

  function clearInvalidSelection() {
    if (!state.selected) return;
    var r = state.selected.rowIdx;
    var k = state.selected.keyIdx;
    if (!state.model.rows[r] || !state.model.rows[r].keys[k]) {
      state.selected = null;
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
    els.metaName.value = state.model.name || "";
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
      state.selected = { rowIdx: insertIdx, keyIdx: 0 };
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
      state.selected = { rowIdx: rowIdx, keyIdx: insertIdx };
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
        keyEl.setAttribute("data-row-idx", String(rIdx));
        keyEl.setAttribute("data-key-idx", String(kIdx));

        var w = parseFloat(key.width) || 1;
        var sh = parseFloat(key.shift) || 0;
        keyEl.style.width = Math.max(24, Math.round(w * 42)) + "px";
        if (sh > 0) {
          keyEl.style.marginLeft = Math.round(sh * 42) + "px";
          var shBadge = document.createElement("span");
          shBadge.className = "canvas-key-shift-badge";
          shBadge.textContent = "+" + key.shift;
          keyEl.appendChild(shBadge);
        }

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

  function globalDisplayLabel(tok) {
    return window.LayoutCatalog.displayLabelForToken(tok);
  }

  function renderInspector() {
    if (!state.selected || !state.model.rows[state.selected.rowIdx] || !state.model.rows[state.selected.rowIdx].keys[state.selected.keyIdx]) {
      els.inspectorEmpty.classList.remove("hidden");
      els.inspectorControls.classList.add("hidden");
      return;
    }
    els.inspectorEmpty.classList.add("hidden");
    els.inspectorControls.classList.remove("hidden");
    var r = state.selected.rowIdx;
    var k = state.selected.keyIdx;
    var keyObj = state.model.rows[r].keys[k];
    els.inspPosLabel.textContent = "R" + (r + 1) + " C" + (k + 1);
    els.inspWidth.value = keyObj.width || "1";
    els.inspShift.value = keyObj.shift || "0";
    els.inspRole.value = keyObj.role || "normal";
    els.inspIndication.value = keyObj.indication || "";
    els.inspAnticircle.value = keyObj.anticircle || "";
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
    var lensW = els.dropLens.offsetWidth || 210;
    var lensH = els.dropLens.offsetHeight || 195;
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var left = Math.max(8, Math.min(vw - lensW - 8, rect.left + rect.width / 2 - lensW / 2));
    var top = rect.top - lensH - 10;
    if (top < 8) {
      top = Math.min(vh - lensH - 8, rect.bottom + 10);
    }
    els.dropLens.style.left = Math.round(left) + "px";
    els.dropLens.style.top = Math.round(top) + "px";
  }

  function closeLens() {
    if (lens.extractTimer) {
      clearTimeout(lens.extractTimer);
      lens.extractTimer = null;
    }
    lens.extractDir = null;
    lens.open = false;
    lens.activeDir = null;
    els.dropLens.classList.add("hidden");
  }

  function findNearestLensDir(x, y) {
    var lensRect = els.dropLens.getBoundingClientRect();
    if (
      x < lensRect.left - LENS_CUSHION_PX ||
      x > lensRect.right + LENS_CUSHION_PX ||
      y < lensRect.top - LENS_CUSHION_PX ||
      y > lensRect.bottom + LENS_CUSHION_PX
    ) {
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
          state.selected = { rowIdx: rowIdx, keyIdx: keyIdx };
          renderCanvas();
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

    // 1. If 3x3 drop lens is already open, handle forgiving nearest-slot snap exclusively (zero gutter conflict).
    if (lens.open && lens.mode === "drop") {
      var snappedDir = findNearestLensDir(drag.x, drag.y);
      if (snappedDir !== null) {
        lens.activeDir = snappedDir;
        return;
      }
      closeLens();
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
      if (!drag.hoverKeyCoords || drag.hoverKeyCoords.rowIdx !== rIdx || drag.hoverKeyCoords.keyIdx !== kIdx) {
        clearHoverKeyTimer();
        drag.hoverKeyCoords = { rowIdx: rIdx, keyIdx: kIdx };
        keyEl.classList.add("hover-arming");
        drag.hoverKeyTimer = setTimeout(function () {
          drag.hoverKeyTimer = null;
          keyEl.classList.remove("hover-arming");
          if (drag.active) {
            openLens(rIdx, kIdx, keyEl, "drop");
            lens.activeDir = findNearestLensDir(drag.x, drag.y);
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
    state.selected = { rowIdx: rowIdx, keyIdx: keyIdx };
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
      state.selected = { rowIdx: insertRow, keyIdx: 0 };
      setStatus("Inserted new row #" + (insertRow + 1) + " with '" + drag.token + "'.", "ok");
    } else if (gType === "key") {
      var rIdx = parseInt(gutterEl.getAttribute("data-row-idx"), 10);
      var kInsert = parseInt(gutterEl.getAttribute("data-key-insert"), 10);
      state.model.rows[rIdx].keys.splice(kInsert, 0, newKey);
      state.selected = { rowIdx: rIdx, keyIdx: kInsert };
      setStatus("Inserted '" + drag.token + "' in Row " + (rIdx + 1) + ".", "ok");
    } else if (gType === "corner-key") {
      var crIdx = parseInt(gutterEl.getAttribute("data-row-idx"), 10);
      var side = gutterEl.getAttribute("data-key-side");
      var targetRow = state.model.rows[crIdx];
      var cInsert = side === "left" ? 0 : targetRow.keys.length;
      targetRow.keys.splice(cInsert, 0, newKey);
      state.selected = { rowIdx: crIdx, keyIdx: cInsert };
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
      var dir = findNearestLensDir(x, y) || lens.activeDir;
      var lr = lens.rowIdx;
      var lk = lens.keyIdx;
      closeLens();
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
    closeLens();
    renderAll();
    if (label) {
      setStatus(label, "ok");
    }
  }

  function wireControls() {
    els.btnClose.addEventListener("click", function () {
      if (hasBridge()) window.AndroidBridge.closeEditor();
    });
    els.btnUndo.addEventListener("click", undo);
    els.btnRedo.addEventListener("click", redo);
    els.btnTest.addEventListener("click", function () {
      if (hasBridge()) window.AndroidBridge.toggleTestInput();
      else setStatus("Live IME test box is available inside the Android app.", "info");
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

    els.metaName.addEventListener("change", function () {
      pushUndo();
      state.model.name = els.metaName.value.trim();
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
      if (!val || !window.LayoutCatalog.PRESETS[val]) return;
      loadXmlIntoEditor(window.LayoutCatalog.PRESETS[val], true, "Loaded preset: " + val + ".");
    });

    els.locToggle.addEventListener("change", function () {
      state.locPrefix = els.locToggle.checked;
    });

    // Inspector fields
    els.inspWidth.addEventListener("change", function () {
      if (!state.selected) return;
      pushUndo();
      var v = parseFloat(els.inspWidth.value);
      state.model.rows[state.selected.rowIdx].keys[state.selected.keyIdx].width = (!isNaN(v) && v > 0) ? String(v) : "";
      renderCanvas();
    });
    els.inspShift.addEventListener("change", function () {
      if (!state.selected) return;
      pushUndo();
      var v = parseFloat(els.inspShift.value);
      state.model.rows[state.selected.rowIdx].keys[state.selected.keyIdx].shift = (!isNaN(v) && v >= 0) ? String(v) : "";
      renderCanvas();
    });
    els.inspRole.addEventListener("change", function () {
      if (!state.selected) return;
      pushUndo();
      state.model.rows[state.selected.rowIdx].keys[state.selected.keyIdx].role = els.inspRole.value;
      renderCanvas();
    });
    els.inspIndication.addEventListener("change", function () {
      if (!state.selected) return;
      pushUndo();
      state.model.rows[state.selected.rowIdx].keys[state.selected.keyIdx].indication = els.inspIndication.value.trim();
    });
    els.inspAnticircle.addEventListener("change", function () {
      if (!state.selected) return;
      pushUndo();
      state.model.rows[state.selected.rowIdx].keys[state.selected.keyIdx].anticircle = els.inspAnticircle.value.trim();
    });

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
      state.selected = { rowIdx: r, keyIdx: k + 1 };
      renderAll();
    });

    els.inspDelKey.addEventListener("click", function () {
      if (!state.selected) return;
      var r = state.selected.rowIdx;
      var k = state.selected.keyIdx;
      if (state.model.rows.length === 1 && state.model.rows[0].keys.length <= 1) {
        setStatus("Cannot delete the last remaining key on the layout.", "err");
        return;
      }
      pushUndo();
      state.model.rows[r].keys.splice(k, 1);
      if (state.model.rows[r].keys.length === 0) {
        state.model.rows.splice(r, 1);
      }
      state.selected = null;
      renderAll();
      setStatus("Deleted key.", "ok");
    });

    els.lensClose.addEventListener("click", closeLens);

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
    }
  };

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
      metaScript: byId("meta-script"),
      metaBottomRow: byId("meta-bottom-row"),
      metaEmbeddedNum: byId("meta-embedded-num"),
      metaLocaleExtra: byId("meta-locale-extra"),
      presetSelect: byId("preset-select"),
      statusBar: byId("status-bar"),
      keyboardFrame: byId("keyboard-frame"),
      inspectorEmpty: byId("inspector-empty"),
      inspectorControls: byId("inspector-controls"),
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
