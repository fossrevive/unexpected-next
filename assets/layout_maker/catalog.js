/* Offline catalog of Unexpected Keyboard key values and built-in XML presets. */
(function (global) {
  "use strict";

  function makeCharEntries(chars, descFn) {
    return chars.map(function (ch) {
      return { token: ch, label: ch, desc: descFn(ch) };
    });
  }

  var CATALOG_GROUPS = [
    {
      id: "letters",
      title: "Letters",
      items: makeCharEntries(
        "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ".split(""),
        function (ch) {
          return "Types the letter '" + ch + "'. Shift/Fn modifiers apply automatically unless overridden by <modmap>.";
        }
      )
    },
    {
      id: "digits_symbols",
      title: "Digits & Symbols",
      items: makeCharEntries(
        [
          "0","1","2","3","4","5","6","7","8","9",
          "!","@","#","$","%","^","&","*","(",")",
          "-","_","=","+","[","]","{","}","\\","|",
          ";",":","'","\"",",",".","<",">","/","?",
          "~","`","€","£","¥","₹","§","°","†","•"
        ],
        function (ch) {
          return "Types the character '" + ch + "'. XML special characters (<, >, &, \", \\n, \\t) are escaped automatically on export.";
        }
      )
    },
    {
      id: "modifiers",
      title: "Modifiers",
      items: [
        { token: "shift", label: "⇧", desc: "System Shift modifier. Capitalizes the next letter or applies Shift mappings." },
        { token: "ctrl", label: "Ctrl", desc: "System Control modifier sent to the target app (for shortcuts like Ctrl+C or terminal apps)." },
        { token: "alt", label: "Alt", desc: "System Alt modifier sent to the target app." },
        { token: "meta", label: "Meta", desc: "System Meta/Super modifier (equivalent to the Windows/Command key)." },
        { token: "fn", label: "Fn", desc: "Keyboard-internal Fn layer modifier that turns letters and symbols into alternate characters." },
        { token: "compose", label: "Cmp", desc: "Compose key. Starts Linux-style multi-key compose sequences (e.g., Compose + A + ' -> Á)." },
        { token: "capslock", label: "⇪", desc: "Caps Lock toggle. Activates and locks Shift until tapped again." }
      ]
    },
    {
      id: "app_nav",
      title: "App & Nav",
      items: [
        { token: "esc", label: "Esc", desc: "Sends Android KEYCODE_ESCAPE to the app (useful in Vim, Termux, and dialogs)." },
        { token: "enter", label: "↵", desc: "Sends Android KEYCODE_ENTER. Differs from literal \\n in some apps." },
        { token: "tab", label: "⇥", desc: "Sends Android KEYCODE_TAB for focus navigation or indentation." },
        { token: "backspace", label: "⌫", desc: "Deletes the character before the cursor (or selection)." },
        { token: "delete", label: "⌦", desc: "Forward-deletes the character after the cursor (KEYCODE_FORWARD_DEL)." },
        { token: "insert", label: "Ins", desc: "Sends Android KEYCODE_INSERT." },
        { token: "up", label: "↑", desc: "Moves cursor or focus up (DPAD_UP)." },
        { token: "down", label: "↓", desc: "Moves cursor or focus down (DPAD_DOWN)." },
        { token: "left", label: "←", desc: "Moves cursor or focus left (DPAD_LEFT)." },
        { token: "right", label: "→", desc: "Moves cursor or focus right (DPAD_RIGHT)." },
        { token: "home", label: "Home", desc: "Jumps cursor to start of line or document (KEYCODE_MOVE_HOME)." },
        { token: "end", label: "End", desc: "Jumps cursor to end of line or document (KEYCODE_MOVE_END)." },
        { token: "page_up", label: "PgUp", desc: "Scrolls or moves one page up (KEYCODE_PAGE_UP)." },
        { token: "page_down", label: "PgDn", desc: "Scrolls or moves one page down (KEYCODE_PAGE_DOWN)." },
        { token: "scroll_lock", label: "Scrl", desc: "Sends Android KEYCODE_SCROLL_LOCK." },
        { token: "menu", label: "Menu", desc: "Sends Android KEYCODE_MENU." },
        { token: "f1", label: "F1", desc: "Function key F1." },
        { token: "f2", label: "F2", desc: "Function key F2." },
        { token: "f3", label: "F3", desc: "Function key F3." },
        { token: "f4", label: "F4", desc: "Function key F4." },
        { token: "f5", label: "F5", desc: "Function key F5." },
        { token: "f6", label: "F6", desc: "Function key F6." },
        { token: "f7", label: "F7", desc: "Function key F7." },
        { token: "f8", label: "F8", desc: "Function key F8." },
        { token: "f9", label: "F9", desc: "Function key F9." },
        { token: "f10", label: "F10", desc: "Function key F10." },
        { token: "f11", label: "F11", desc: "Function key F11." },
        { token: "f12", label: "F12", desc: "Function key F12." },
        { token: "copy", label: "Copy", desc: "Sends the standard Android Copy editing action." },
        { token: "paste", label: "Paste", desc: "Sends the standard Android Paste editing action." },
        { token: "cut", label: "Cut", desc: "Sends the standard Android Cut editing action." },
        { token: "selectAll", label: "SelAll", desc: "Selects all text in the active input field." },
        { token: "pasteAsPlainText", label: "PasteTxt", desc: "Pastes clipboard content without formatting." },
        { token: "undo", label: "Undo", desc: "Sends the Undo editing action." },
        { token: "redo", label: "Redo", desc: "Sends the Redo editing action." }
      ]
    },
    {
      id: "edit_space",
      title: "Edit & Space",
      items: [
        { token: "space", label: "␣", desc: "Main space bar (also supports horizontal cursor sliding when configured)." },
        { token: "nbsp", label: "NBSP", desc: "Types a non-breaking space (U+00A0)." },
        { token: "nnbsp", label: "NNBSP", desc: "Types a narrow non-breaking space (U+202F)." },
        { token: "zwj", label: "ZWJ", desc: "Zero-width joiner (U+200D) for emoji and script ligatures." },
        { token: "zwnj", label: "ZWNJ", desc: "Zero-width non-joiner (U+200C) to prevent ligature joining." },
        { token: "\\n", label: "\\n", desc: "Types a literal newline character (distinct from Enter/Action in some apps)." },
        { token: "\\t", label: "\\t", desc: "Types a literal tab character (distinct from Tab keyevent)." },
        { token: "cursor_left", label: "⇠", desc: "Slider key: slides cursor smoothly left inside the text box." },
        { token: "cursor_right", label: "⇢", desc: "Slider key: slides cursor smoothly right inside the text box." },
        { token: "cursor_up", label: "⇡", desc: "Slider key: moves cursor up (may leave single-line boxes)." },
        { token: "cursor_down", label: "⇣", desc: "Slider key: moves cursor down (may leave single-line boxes)." },
        { token: "delete_word", label: "⌫W", desc: "Deletes the word to the left of the cursor." },
        { token: "forward_delete_word", label: "⌦W", desc: "Deletes the word to the right of the cursor." }
      ]
    },
    {
      id: "diacritics",
      title: "Diacritics",
      items: [
        { token: "accent_aigu", label: "´", desc: "Dead key: acute accent (e.g., á)." },
        { token: "accent_caron", label: "ˇ", desc: "Dead key: caron / háček (e.g., č)." },
        { token: "accent_cedille", label: "¸", desc: "Dead key: cedilla (e.g., ç)." },
        { token: "accent_circonflexe", label: "^", desc: "Dead key: circumflex (e.g., â)." },
        { token: "accent_grave", label: "`", desc: "Dead key: grave accent (e.g., à)." },
        { token: "accent_macron", label: "¯", desc: "Dead key: macron (e.g., ā)." },
        { token: "accent_ring", label: "˚", desc: "Dead key: ring above (e.g., å)." },
        { token: "accent_tilde", label: "~", desc: "Dead key: tilde (e.g., ã)." },
        { token: "accent_trema", label: "¨", desc: "Dead key: diaeresis / umlaut (e.g., ä)." },
        { token: "accent_ogonek", label: "˛", desc: "Dead key: ogonek (e.g., ą)." },
        { token: "accent_dot_above", label: "˙", desc: "Dead key: dot above (ż, or dotless ı when applied to i)." },
        { token: "accent_double_aigu", label: "˝", desc: "Dead key: double acute accent (e.g., ő)." },
        { token: "accent_slash", label: "/", desc: "Dead key: stroke / slash through (e.g., ø)." },
        { token: "accent_arrow_right", label: "⃗", desc: "Dead key: right arrow above (vector notation a⃗)." },
        { token: "accent_breve", label: "˘", desc: "Dead key: breve (e.g., ă)." },
        { token: "accent_bar", label: "̵", desc: "Dead key: bar / strikethrough (e.g., ɨ)." },
        { token: "accent_dot_below", label: "̣", desc: "Dead key: dot below (e.g., ạ)." },
        { token: "accent_horn", label: "̛", desc: "Dead key: horn accent (e.g., ơ)." },
        { token: "accent_hook_above", label: "̉", desc: "Dead key: hook above (e.g., ả)." },
        { token: "accent_double_grave", label: "̏", desc: "Dead key: double grave accent (e.g., ȁ)." },
        { token: "accent_small_caps", label: "Aᴀ", desc: "Dead key: transforms letters to Unicode small capitals (ᴀ)." },
        { token: "superscript", label: "Sup", desc: "Dead key: transforms next character to superscript (ᵃ)." },
        { token: "subscript", label: "Sub", desc: "Dead key: transforms next character to subscript (ₐ)." },
        { token: "ordinal", label: "Ord", desc: "Dead key: turns a and o into ª and º." },
        { token: "arrows", label: "Arr", desc: "Dead key: turns digits 1-4 and 6-9 into directional arrows." },
        { token: "box", label: "Box", desc: "Dead key: turns 0-9 and . into thin box-drawing characters." }
      ]
    },
    {
      id: "bidi_ar_he",
      title: "Bidi / Ar / He",
      items: [
        { token: "lrm", label: "↱", desc: "Inserts Unicode Left-to-Right Mark (U+200E)." },
        { token: "rlm", label: "↰", desc: "Inserts Unicode Right-to-Left Mark (U+200F)." },
        { token: "b(", label: "(rtl", desc: "Bidirectional mirrored '(' for RTL layouts (types ')')." },
        { token: "b)", label: ")rtl", desc: "Bidirectional mirrored ')' for RTL layouts (types '(')." },
        { token: "b[", label: "[rtl", desc: "Bidirectional mirrored '[' for RTL layouts (types ']')." },
        { token: "b]", label: "]rtl", desc: "Bidirectional mirrored ']' for RTL layouts (types '[')." },
        { token: "b{", label: "{rtl", desc: "Bidirectional mirrored '{' for RTL layouts (types '}')." },
        { token: "b}", label: "}rtl", desc: "Bidirectional mirrored '}' for RTL layouts (types '{')." },
        { token: "blt", label: "<rtl", desc: "Bidirectional mirrored '<' for RTL layouts (types '>')." },
        { token: "bgt", label: ">rtl", desc: "Bidirectional mirrored '>' for RTL layouts (types '<')." },
        { token: "combining_fatha", label: "َ", desc: "Arabic combining fatha (U+064E)." },
        { token: "combining_dammah", label: "ُ", desc: "Arabic combining dammah (U+064F)." },
        { token: "combining_kasra", label: "ِ", desc: "Arabic combining kasra (U+0650)." },
        { token: "combining_sukun", label: "ْ", desc: "Arabic combining sukun (U+0652)." },
        { token: "combining_shaddah", label: "ّ", desc: "Arabic combining shaddah (U+0651)." },
        { token: "combining_hamza_above", label: "ٔ", desc: "Arabic combining hamza above (U+0654)." },
        { token: "combining_hamza_below", label: "ٕ", desc: "Arabic combining hamza below (U+0655)." },
        { token: "qamats", label: "קָ", desc: "Hebrew niqqud: qamats (U+05B8)." },
        { token: "patah", label: "פַ", desc: "Hebrew niqqud: patah (U+05B7)." },
        { token: "sheva", label: "שְ", desc: "Hebrew niqqud: sheva (U+05B0)." },
        { token: "dagesh", label: "דּ", desc: "Hebrew niqqud: dagesh / mapiq (U+05BC)." },
        { token: "hiriq", label: "חִ", desc: "Hebrew niqqud: hiriq (U+05B4)." },
        { token: "segol", label: "סֶ", desc: "Hebrew niqqud: segol (U+05B6)." },
        { token: "tsere", label: "צֵ", desc: "Hebrew niqqud: tsere (U+05B5)." },
        { token: "holam", label: "וֹ", desc: "Hebrew niqqud: holam (U+05B9)." },
        { token: "qubuts", label: "קֻ", desc: "Hebrew niqqud: qubuts (U+05BB)." },
        { token: "hataf_patah", label: "חֲ", desc: "Hebrew niqqud: hataf patah (U+05B2)." },
        { token: "hataf_qamats", label: "חֳ", desc: "Hebrew niqqud: hataf qamats (U+05B3)." },
        { token: "hataf_segol", label: "חֱ", desc: "Hebrew niqqud: hataf segol (U+05B1)." },
        { token: "shindot", label: "שׁ", desc: "Hebrew shin dot (U+05C1)." },
        { token: "shindot_placeholder", label: "shindot?", desc: "Hebrew shin dot placeholder (shown when Fn is pressed)." },
        { token: "sindot", label: "שׂ", desc: "Hebrew sin dot (U+05C2)." },
        { token: "sindot_placeholder", label: "sindot?", desc: "Hebrew sin dot placeholder (shown when Fn is pressed)." },
        { token: "geresh", label: "׳", desc: "Hebrew punctuation: geresh (U+05F3)." },
        { token: "gershayim", label: "״", desc: "Hebrew punctuation: gershayim (U+05F4)." },
        { token: "maqaf", label: "־", desc: "Hebrew punctuation: maqaf (U+05BE)." },
        { token: "rafe", label: "פֿ", desc: "Hebrew biblical diacritic: rafe (U+05BF)." },
        { token: "ole", label: "ע֫", desc: "Hebrew biblical mark: ole (U+05AB)." },
        { token: "ole_placeholder", label: "ole?", desc: "Hebrew ole placeholder (shown when Fn is pressed)." },
        { token: "meteg", label: "מֽ", desc: "Hebrew biblical mark: meteg / siluq (U+05BD)." },
        { token: "meteg_placeholder", label: "meteg?", desc: "Hebrew meteg placeholder (shown when Fn is pressed)." }
      ]
    },
    {
      id: "layers",
      title: "Layers & App",
      items: [
        { token: "config", label: "⚙", desc: "Opens Unexpected Keyboard Settings." },
        { token: "switch_text", label: "ABC", desc: "Switches back to the main text keyboard layer." },
        { token: "switch_numeric", label: "123+", desc: "Switches to the numeric & symbols layer." },
        { token: "switch_emoji", label: "☺", desc: "Opens the emoji picker pane." },
        { token: "switch_back_emoji", label: "ABC↩", desc: "Returns from the emoji pane to the text layer." },
        { token: "switch_clipboard", label: "📋", desc: "Opens the clipboard history pane." },
        { token: "switch_back_clipboard", label: "ABC📋", desc: "Returns from the clipboard pane to the text layer." },
        { token: "switch_greekmath", label: "πλ∇", desc: "Switches to the Greek & Math symbols layer." },
        { token: "switch_forward", label: "Lang→", desc: "Switches forward to the next enabled keyboard layout." },
        { token: "switch_backward", label: "←Lang", desc: "Switches backward to the previous enabled keyboard layout." },
        { token: "change_method", label: "🌐", desc: "Opens the system Android input method picker dialog." },
        { token: "change_method_prev", label: "🌐←", desc: "Switches directly to the previously used input method." },
        { token: "change_method_next", label: "🌐→", desc: "Switches to the next system input method." },
        { token: "action", label: "Action", desc: "Context-sensitive IME action key (Search, Send, Done, Next, Go)." },
        { token: "voice_typing", label: "🎤", desc: "Starts voice typing with the active voice input provider." },
        { token: "voice_typing_chooser", label: "🎤▾", desc: "Shows a chooser to pick a voice typing provider and begin dictating." },
        { token: "shareText", label: "Share", desc: "Emits an Android Share intent for the currently selected text." },
        { token: "hide_self", label: "⊻", desc: "Hides the software keyboard." },
        { token: "change_dictionary", label: "Dict", desc: "Opens the dictionary language switcher dialog." },
        { token: "complete_first", label: "Sug1", desc: "Inserts the top (center) word suggestion." },
        { token: "complete_second", label: "Sug2", desc: "Inserts the second (right) word suggestion." },
        { token: "complete_third", label: "Sug3", desc: "Inserts the third (left) word suggestion." },
        { token: "complete_emoji", label: "Sug☺", desc: "Inserts the emoji suggestion." },
        { token: "f11_placeholder", label: "F11?", desc: "Placeholder for F11; hidden unless Fn modifier is active." },
        { token: "f12_placeholder", label: "F12?", desc: "Placeholder for F12; hidden unless Fn modifier is active." },
        { token: "removed", label: "∅", desc: "Removed placeholder key (intentionally performs no action)." },
        { token: "replaceText", label: "repl", desc: "Unused Android context action placeholder (no-op in most apps)." },
        { token: "textAssist", label: "assist", desc: "Unused Android text assist placeholder." },
        { token: "autofill", label: "auto", desc: "Unused Android autofill placeholder." }
      ]
    },
    {
      id: "custom",
      title: "Custom / Macro",
      items: []
    }
  ];

  var TOKEN_INDEX = {};
  CATALOG_GROUPS.forEach(function (g) {
    g.items.forEach(function (it) {
      TOKEN_INDEX[it.token] = it;
    });
  });

  function describeToken(rawToken) {
    if (!rawToken) {
      return { token: "", label: "", desc: "Empty slot." };
    }
    var isLoc = rawToken.indexOf("loc ") === 0;
    var base = isLoc ? rawToken.slice(4) : rawToken;
    var found = TOKEN_INDEX[base];
    if (found) {
      return {
        token: rawToken,
        label: found.label,
        desc: (isLoc ? "[loc placeholder: hidden unless enabled in Extra Keys or locale] " : "") + found.desc
      };
    }
    if (base.indexOf(":") !== -1) {
      var parts = base.split(":");
      return {
        token: rawToken,
        label: parts[0] || base,
        desc: (isLoc ? "[loc] " : "") + "Custom legend/macro key definition: " + base
      };
    }
    return {
      token: rawToken,
      label: base,
      desc: (isLoc ? "[loc] " : "") + "Literal text key outputting '" + base + "'."
    };
  }

  function displayLabelForToken(rawToken) {
    if (!rawToken) return "";
    var isLoc = rawToken.indexOf("loc ") === 0;
    var base = isLoc ? rawToken.slice(4) : rawToken;
    var found = TOKEN_INDEX[base];
    if (found) return found.label;
    var colonIdx = base.indexOf(":");
    if (colonIdx > 0 && base.charAt(0) !== ":") {
      return base.slice(0, colonIdx);
    }
    return base;
  }

  var PRESET_QWERTY =
    '<?xml version="1.0" encoding="utf-8"?>\n' +
    '<keyboard name="QWERTY (US)" script="latin">\n' +
    '  <row>\n' +
    '    <key c="q" ne="1" se="loc esc"/>\n' +
    '    <key c="w" nw="~" ne="2" sw="@"/>\n' +
    '    <key c="e" nw="!" ne="3" sw="#" se="loc €"/>\n' +
    '    <key c="r" ne="4" sw="$"/>\n' +
    '    <key c="t" ne="5" sw="%"/>\n' +
    '    <key c="y" ne="6" sw="^"/>\n' +
    '    <key c="u" ne="7" sw="&amp;"/>\n' +
    '    <key c="i" ne="8" sw="*"/>\n' +
    '    <key c="o" ne="9" sw="(" se=")"/>\n' +
    '    <key c="p" ne="0"/>\n' +
    '  </row>\n' +
    '  <row>\n' +
    '    <key shift="0.5" c="a" nw="loc tab" ne="`"/>\n' +
    '    <key c="s" ne="loc §" sw="loc ß"/>\n' +
    '    <key c="d"/>\n' +
    '    <key c="f"/>\n' +
    '    <key c="g" ne="-" sw="_"/>\n' +
    '    <key c="h" ne="=" sw="+"/>\n' +
    '    <key c="j" se="}" sw="{"/>\n' +
    '    <key c="k" sw="[" se="]"/>\n' +
    '    <key c="l" ne="|" sw="\\"/>\n' +
    '  </row>\n' +
    '  <row>\n' +
    '    <key width="1.5" role="action" c="shift" ne="loc capslock"/>\n' +
    '    <key c="z"/>\n' +
    '    <key c="x" ne="loc †"/>\n' +
    '    <key c="c" ne="&lt;" sw="."/>\n' +
    '    <key c="v" ne="&gt;" sw=","/>\n' +
    '    <key c="b" ne="?" sw="/"/>\n' +
    '    <key c="n" ne=":" sw=";"/>\n' +
    '    <key c="m" ne="&quot;" sw="\'"/>\n' +
    '    <key width="1.5" role="action" c="backspace" ne="delete"/>\n' +
    '  </row>\n' +
    '</keyboard>\n';

  var PRESET_QWERTY_LNUM =
    '<?xml version="1.0" encoding="utf-8"?>\n' +
    '<keyboard name="QWERTY (US) lnum" script="latin" bottom_row="false" embedded_number_row="true">\n' +
    '  <row>\n' +
    '    <key width="1.2" role="action" c="7"/>\n' +
    '    <key width="1.2" role="action" c="8"/>\n' +
    '    <key width="1.2" role="action" c="9"/>\n' +
    '    <key c="q" ne="1" se="loc esc"/>\n' +
    '    <key c="w" nw="~" ne="2" sw="\\@"/>\n' +
    '    <key c="e" nw="!" ne="3" sw="\\#" se="loc €"/>\n' +
    '    <key c="r" ne="4" sw="$"/>\n' +
    '    <key c="t" ne="5" sw="%"/>\n' +
    '    <key c="y" ne="6" sw="^"/>\n' +
    '    <key c="u" ne="7" sw="&amp;"/>\n' +
    '    <key c="i" ne="8" sw="*"/>\n' +
    '    <key c="o" ne="9" sw="(" se=")"/>\n' +
    '    <key c="p" ne="0"/>\n' +
    '  </row>\n' +
    '  <row>\n' +
    '    <key width="1.2" role="action" c="4"/>\n' +
    '    <key width="1.2" role="action" c="5"/>\n' +
    '    <key width="1.2" role="action" c="6"/>\n' +
    '    <key shift="0.5" c="a" nw="loc tab" ne="`"/>\n' +
    '    <key c="s" ne="loc §" sw="loc ß"/>\n' +
    '    <key c="d"/>\n' +
    '    <key c="f"/>\n' +
    '    <key c="g" ne="-" sw="_"/>\n' +
    '    <key c="h" ne="=" sw="+"/>\n' +
    '    <key c="j" se="}" sw="{"/>\n' +
    '    <key c="k" sw="[" se="]"/>\n' +
    '    <key c="l" ne="|" sw="\\\\"/>\n' +
    '  </row>\n' +
    '  <row>\n' +
    '    <key width="1.2" role="action" c="1"/>\n' +
    '    <key width="1.2" role="action" c="2"/>\n' +
    '    <key width="1.2" role="action" c="3"/>\n' +
    '    <key width="1.5" role="action" c="shift" ne="loc capslock"/>\n' +
    '    <key c="z"/>\n' +
    '    <key c="x" ne="loc †"/>\n' +
    '    <key c="c" ne="&lt;" sw="."/>\n' +
    '    <key c="v" ne="&gt;" sw=","/>\n' +
    '    <key c="b" ne="\\?" sw="/"/>\n' +
    '    <key c="n" ne=":" sw=";"/>\n' +
    '    <key c="m" ne="&quot;" sw="\'"/>\n' +
    '    <key width="1.5" role="action" c="backspace" ne="delete"/>\n' +
    '  </row>\n' +
    '  <row height="0.95">\n' +
    '    <key width="1.2" role="action" c="0"/>\n' +
    '    <key width="1.2" role="action" c="."/>\n' +
    '    <key width="1.2" role="action" c="="/>\n' +
    '    <key width="1.6" role="action" c="ctrl" nw="loc switch_greekmath" ne="loc meta" sw="loc switch_clipboard" se="switch_numeric"/>\n' +
    '    <key width="1.2" role="action" c="fn" nw="loc alt" ne="loc change_method" sw="switch_emoji" se="config"/>\n' +
    '    <key width="4" role="space_bar" c="space" n="switch_forward" s="switch_backward" w="cursor_left" e="cursor_right"/>\n' +
    '    <key width="1.2" role="action" c="loc compose" n="up" e="right" w="left" s="down" nw="loc home" ne="loc page_up" sw="loc end" se="loc page_down"/>\n' +
    '    <key width="2" role="action" c="enter" nw="loc voice_typing" ne="action"/>\n' +
    '  </row>\n' +
    '</keyboard>\n';

  var PRESET_BLANK =
    '<?xml version="1.0" encoding="utf-8"?>\n' +
    '<keyboard name="Custom Blank" script="latin">\n' +
    '  <row>\n' +
    '    <key/>\n' +
    '    <key/>\n' +
    '    <key/>\n' +
    '    <key/>\n' +
    '  </row>\n' +
    '</keyboard>\n';

  var PRESET_DESKTOP_104 =
    '<?xml version="1.0" encoding="utf-8"?>\n' +
    '<keyboard name="Full Desktop (104-key)" script="latin" bottom_row="false" embedded_number_row="true" locale_extra_keys="false">\n' +
    '  <row height="0.72">\n' +
    '    <key role="action" c="esc"/>\n' +
    '    <key shift="0.5" role="action" c="f1"/>\n' +
    '    <key role="action" c="f2"/>\n' +
    '    <key role="action" c="f3"/>\n' +
    '    <key role="action" c="f4"/>\n' +
    '    <key shift="0.3" role="action" c="f5"/>\n' +
    '    <key role="action" c="f6"/>\n' +
    '    <key role="action" c="f7"/>\n' +
    '    <key role="action" c="f8"/>\n' +
    '    <key shift="0.3" role="action" c="f9"/>\n' +
    '    <key role="action" c="f10"/>\n' +
    '    <key role="action" c="f11"/>\n' +
    '    <key role="action" c="f12"/>\n' +
    '    <key shift="0.3" role="action" c="scroll_lock"/>\n' +
    '    <key role="action" c="config"/>\n' +
    '    <key role="action" c="hide_self"/>\n' +
    '  </row>\n' +
    '  <row height="0.82">\n' +
    '    <key c="`" nw="~"/>\n' +
    '    <key c="1" nw="!"/>\n' +
    '    <key c="2" nw="@"/>\n' +
    '    <key c="3" nw="#"/>\n' +
    '    <key c="4" nw="$"/>\n' +
    '    <key c="5" nw="%"/>\n' +
    '    <key c="6" nw="^"/>\n' +
    '    <key c="7" nw="&amp;"/>\n' +
    '    <key c="8" nw="*"/>\n' +
    '    <key c="9" nw="("/>\n' +
    '    <key c="0" nw=")"/>\n' +
    '    <key c="-" nw="_"/>\n' +
    '    <key c="=" nw="+"/>\n' +
    '    <key width="1.8" role="action" c="backspace"/>\n' +
    '    <key shift="0.3" role="action" c="insert"/>\n' +
    '    <key role="action" c="home"/>\n' +
    '    <key role="action" c="page_up"/>\n' +
    '    <key shift="0.3" role="action" c="/"/>\n' +
    '    <key role="action" c="*"/>\n' +
    '    <key role="action" c="-"/>\n' +
    '  </row>\n' +
    '  <row height="0.82">\n' +
    '    <key width="1.4" role="action" c="tab"/>\n' +
    '    <key c="q"/>\n' +
    '    <key c="w"/>\n' +
    '    <key c="e"/>\n' +
    '    <key c="r"/>\n' +
    '    <key c="t"/>\n' +
    '    <key c="y"/>\n' +
    '    <key c="u"/>\n' +
    '    <key c="i"/>\n' +
    '    <key c="o"/>\n' +
    '    <key c="p"/>\n' +
    '    <key c="[" nw="{"/>\n' +
    '    <key c="]" nw="}"/>\n' +
    '    <key width="1.4" c="\\" nw="|"/>\n' +
    '    <key shift="0.3" role="action" c="delete"/>\n' +
    '    <key role="action" c="end"/>\n' +
    '    <key role="action" c="page_down"/>\n' +
    '    <key shift="0.3" c="7" s="home"/>\n' +
    '    <key c="8" s="up"/>\n' +
    '    <key c="9" s="page_up"/>\n' +
    '    <key role="action" c="+"/>\n' +
    '  </row>\n' +
    '  <row height="0.82">\n' +
    '    <key width="1.6" role="action" c="capslock"/>\n' +
    '    <key c="a"/>\n' +
    '    <key c="s"/>\n' +
    '    <key c="d"/>\n' +
    '    <key c="f"/>\n' +
    '    <key c="g"/>\n' +
    '    <key c="h"/>\n' +
    '    <key c="j"/>\n' +
    '    <key c="k"/>\n' +
    '    <key c="l"/>\n' +
    '    <key c=";" nw=":"/>\n' +
    '    <key c="\'" nw="&quot;"/>\n' +
    '    <key width="2.2" role="action" c="enter"/>\n' +
    '    <key shift="3.6" c="4" s="left"/>\n' +
    '    <key c="5"/>\n' +
    '    <key c="6" s="right"/>\n' +
    '  </row>\n' +
    '  <row height="0.82">\n' +
    '    <key width="2.0" role="action" c="shift"/>\n' +
    '    <key c="z"/>\n' +
    '    <key c="x"/>\n' +
    '    <key c="c"/>\n' +
    '    <key c="v"/>\n' +
    '    <key c="b"/>\n' +
    '    <key c="n"/>\n' +
    '    <key c="m"/>\n' +
    '    <key c="," nw="&lt;"/>\n' +
    '    <key c="." nw="&gt;"/>\n' +
    '    <key c="/" nw="?"/>\n' +
    '    <key width="2.8" role="action" c="shift"/>\n' +
    '    <key shift="1.3" role="action" c="up"/>\n' +
    '    <key shift="1.3" c="1" s="end"/>\n' +
    '    <key c="2" s="down"/>\n' +
    '    <key c="3" s="page_down"/>\n' +
    '  </row>\n' +
    '  <row height="0.82">\n' +
    '    <key width="1.3" role="action" c="ctrl"/>\n' +
    '    <key width="1.2" role="action" c="meta"/>\n' +
    '    <key width="1.2" role="action" c="alt"/>\n' +
    '    <key width="5.8" role="space_bar" c="space" w="cursor_left" e="cursor_right" n="switch_forward"/>\n' +
    '    <key width="1.2" role="action" c="alt"/>\n' +
    '    <key width="1.2" role="action" c="fn"/>\n' +
    '    <key width="1.2" role="action" c="menu"/>\n' +
    '    <key width="1.7" role="action" c="ctrl"/>\n' +
    '    <key shift="0.3" role="action" c="left"/>\n' +
    '    <key role="action" c="down"/>\n' +
    '    <key role="action" c="right"/>\n' +
    '    <key shift="0.3" width="2.0" c="0" s="insert"/>\n' +
    '    <key c="." s="delete"/>\n' +
    '    <key role="action" c="enter"/>\n' +
    '  </row>\n' +
    '</keyboard>\n';

  global.LayoutCatalog = {
    GROUPS: CATALOG_GROUPS,
    PRESETS: {
      qwerty: PRESET_QWERTY,
      qwerty_lnum: PRESET_QWERTY_LNUM,
      blank: PRESET_BLANK,
      desktop104: PRESET_DESKTOP_104
    },
    describeToken: describeToken,
    displayLabelForToken: displayLabelForToken
  };
})(window);
