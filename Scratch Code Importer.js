// ==UserScript==
// @name         Scratch AI Block Importer
// @namespace    http://tampermonkey.net/
// @version      32.2
// @description  Robuster Text-zu-Blöcke Importer für Scratch & PenguinMod – mit klarer Syntax: [Variable] (Wert) <Bedingung>
// @author       Claude / Gemini
// @match        https://scratch.mit.edu/projects/*/editor*
// @match        https://studio.penguinmod.com/*
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    // ================================================================
    // 1. BLOCK REGISTRY
    //    Nur Statement-Blöcke (haben previousStatement in Blockly).
    //    Reporter/Boolean-Blöcke sind NICHT hier — sie werden nur in
    //    boolBlock() / smartInput() intern erzeugt.
    // ================================================================
    const REGISTRY = {
        // MOTION
        "motion_movesteps":          { kw: ["move","gehe","bewege"],                num: [["STEPS",   4, "10"]] },
        "motion_turnright":          { kw: ["turn right","drehe rechts"],           num: [["DEGREES", 4, "15"]] },
        "motion_turnleft":           { kw: ["turn left","drehe links"],             num: [["DEGREES", 4, "15"]] },
        "motion_pointindirection":   { kw: ["point in direction","zeige richtung"], num: [["DIRECTION",8,"90"]] },
        "motion_gotoxy":             { kw: ["go to x","goto x","gehe zu x"],        num: [["X",4,"0"],["Y",4,"0"]] },
        "motion_setx":               { kw: ["set x to","setze x auf"],              num: [["X",4,"0"]]  },
        "motion_sety":               { kw: ["set y to","setze y auf"],              num: [["Y",4,"0"]]  },
        "motion_changexby":          { kw: ["change x by","ändere x um"],           num: [["DX",4,"10"]] },
        "motion_changeyby":          { kw: ["change y by","ändere y um"],           num: [["DY",4,"10"]] },
        "motion_glidesecstoxy":      { kw: ["glide","gleite"],                      num: [["SECS",5,"1"],["X",4,"0"],["Y",4,"0"]] },
        "motion_ifonedgebounce":     { kw: ["if on edge bounce","wenn kante prallen"] },
        "motion_setrotationstyle":   { kw: ["set rotation style","drehstil"],       field: ["STYLE","left-right"] },

        // LOOKS
        "looks_say":                 { kw: ["say","sage"],                          txt: [["MESSAGE","Hello!"]] },
        "looks_sayforsecs":          { kw: ["say for","sage für"],                  txt: [["MESSAGE","Hello!"]], num: [["SECS",5,"2"]] },
        "looks_think":               { kw: ["think","denke"],                       txt: [["MESSAGE","Hmm..."]] },
        "looks_thinkforsecs":        { kw: ["think for","denke für"],               txt: [["MESSAGE","Hmm..."]], num: [["SECS",5,"2"]] },
        "looks_nextcostume":         { kw: ["next costume","nächstes kostüm"] },
        "looks_previouscostume":     { kw: ["previous costume","vorheriges kostüm"] },
        "looks_show":                { kw: ["show","zeige"] },
        "looks_hide":                { kw: ["hide","verstecke"] },
        "looks_setsizeto":           { kw: ["set size","setze größe"],              num: [["SIZE",4,"100"]] },
        "looks_changesizeby":        { kw: ["change size by","ändere größe um"],    num: [["CHANGE",4,"10"]] },
        "looks_seteffectto":         { kw: ["set effect","setze effekt"],           field: ["EFFECT","color"], num: [["VALUE",4,"0"]] },
        "looks_changeeffectby":      { kw: ["change effect","ändere effekt"],       field: ["EFFECT","color"], num: [["CHANGE",4,"25"]] },
        "looks_cleargraphiceffects": { kw: ["clear graphic effects","grafische effekte löschen"] },
        "looks_switchcostumeto":     { kw: ["switch costume","kostüm wechseln"],    menuInput: ["COSTUME","looks_costume","COSTUME","costume1"] },
        "looks_switchbackdropto":    { kw: ["switch backdrop","hintergrund wechseln"], menuInput: ["BACKDROP","looks_backdrops","BACKDROP","backdrop1"] },

        // SOUND
        "sound_stopallsounds":       { kw: ["stop all sounds","stoppe alle klänge"] },
        "sound_setvolumeto":         { kw: ["set volume","lautstärke setzen"],      num: [["VOLUME",5,"100"]] },
        "sound_changevolumeby":      { kw: ["change volume","lautstärke ändern"],   num: [["VOLUME",4,"10"]] },

        // EVENTS
        "event_whenflagclicked":         { kw: ["when green flag","wenn fahne","when flag"],          isHat: true },
        "event_whenkeypressed":          { kw: ["when key","wenn taste gedrückt"],                    isHat: true, field: ["KEY_OPTION","space"] },
        "event_whenthisspriteclicked":   { kw: ["when this sprite clicked","wenn sprite geklickt"],   isHat: true },
        "event_whenstageclicked":        { kw: ["when stage clicked","wenn bühne geklickt"],          isHat: true },
        "event_whenbroadcastreceived":   { kw: ["when i receive","wenn ich empfange"],                isHat: true, field: ["BROADCAST_OPTION","message1"] },
        "event_broadcast":               { kw: ["broadcast","sende"],                                 menuInput: ["BROADCAST_INPUT","event_broadcast_menu","BROADCAST_OPTION","message1"] },
        "event_broadcastandwait":        { kw: ["broadcast and wait","sende und warte"],              menuInput: ["BROADCAST_INPUT","event_broadcast_menu","BROADCAST_OPTION","message1"] },

        // CONTROL
        "control_wait":              { kw: ["wait","warte"],                         num: [["DURATION",5,"1"]] },
        "control_repeat":            { kw: ["repeat","wiederhole"],                  num: [["TIMES",6,"10"]], isC: true },
        "control_forever":           { kw: ["forever","immerfort"],                  isC: true, isTerm: true },
        "control_if":                { kw: ["if","falls"],                           isCond: true, isC: true },
        "control_if_else":           { kw: ["if else","falls sonst"],                isCond: true, isC: true, hasElse: true },
        "control_wait_until":        { kw: ["wait until","warte bis"],               isCond: true },
        "control_repeat_until":      { kw: ["repeat until","wiederhole bis"],        isCond: true, isC: true },
        "control_stop":              { kw: ["stop all","stoppe alles","stop this script","stop other scripts"], field: ["STOP_OPTION","all"], isTerm: true },
        "control_delete_this_clone": { kw: ["delete this clone","klon löschen"] },
        "control_create_clone_of":   { kw: ["create clone","erstelle klon"],         menuInput: ["CLONE_OPTION","control_create_clone_of_menu","CLONE_OPTION","_myself_"] },

        // SENSING
        "sensing_resettimer":        { kw: ["reset timer","stoppuhr zurücksetzen"] },
        "sensing_askandwait":        { kw: ["ask","frage"],                          txt: [["QUESTION","What's your name?"]] },

        // DATA
        "data_setvariableto":        { kw: ["set","setze"],         varField: "VARIABLE", txt: [["VALUE","0"]], numFallback: true },
        "data_changevariableby":     { kw: ["change","ändere"],     varField: "VARIABLE", num: [["VALUE",4,"1"]] },
        "data_showvariable":         { kw: ["show variable","zeige variable"],        varField: "VARIABLE" },
        "data_hidevariable":         { kw: ["hide variable","verstecke variable"],    varField: "VARIABLE" },
        "data_addtolist":            { kw: ["add to list","füge zu liste hinzu"],     txt: [["ITEM","thing"]], listField: "LIST" },
        "data_deleteoflist":         { kw: ["delete of list","lösche aus liste"],     num: [["INDEX",6,"1"]], listField: "LIST" },
        "data_deletealloflist":      { kw: ["delete all of list","lösche alles"],     listField: "LIST" },
    };

    // ================================================================
    // 2. VM DISCOVERY
    // ================================================================
    function findVM() {
        if (window.vm && typeof window.vm.toJSON === 'function') return window.vm;
        for (const el of document.querySelectorAll('*')) {
            const fkey = Object.keys(el).find(k =>
                k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$'));
            if (!fkey) continue;
            const vm = searchFiber(el[fkey], 0);
            if (vm) return vm;
        }
        return null;
    }

    function searchFiber(f, d) {
        if (!f || d > 150) return null;
        const vm = vmFromNode(f);
        if (vm) return vm;
        return searchFiber(f.child, d+1)
            || (d < 4 ? searchFiber(f.sibling, d+1) : null)
            || searchFiber(f.return, d+1);
    }

    function vmFromNode(f) {
        if (!f) return null;
        for (const src of [f.memoizedProps, f.pendingProps, f.stateNode?.props, f.stateNode?.state]) {
            if (!src || typeof src !== 'object') continue;
            if (src.vm?.toJSON) return src.vm;
            for (const v of Object.values(src)) {
                if (v && typeof v === 'object' && typeof v.toJSON === 'function' && v.runtime) return v;
            }
        }
        if (f.stateNode?.toJSON && f.stateNode?.runtime) return f.stateNode;
        return null;
    }

    function getTargetName(vm) {
        const t = vm.runtime.getEditingTarget();
        return t.getName?.() || t.sprite?.name || t.name || null;
    }

    // ================================================================
    // 3. PARSER
    // ================================================================
    const Parser = {
        tokenize(text) {
            return text.split('\n')
                .map(l => ({ raw: l, trim: l.trim(), indent: l.search(/\S|$/) }))
                .filter(l => l.trim && !l.trim.startsWith('//') && !l.trim.startsWith('#'));
        },

        parts(raw) {
            return {
                squares: [...raw.matchAll(/\[([^\]]*)\]/g)].map(m => m[1].trim()),
                rounds:  [...raw.matchAll(/\(([^)]*)\)/g)].map(m => m[1].trim()),
                // FIX: Hier lag der Fehler! <([^>]*)> hat beim > Zeichen in der Mitte abgebrochen.
                // Mit <(.*)> liest der Parser bis zur letzten schließenden spitzen Klammer.
                angle:   (raw.match(/<(.*)>/) || [])[1],
                quoted:  (raw.match(/"([^"]*)"/) || [])[1],
            };
        },

        findOpcode(raw) {
            const r = raw.toLowerCase().trim();
            if (r === 'else' || r === 'sonst') return 'ELSE_MARKER';
            let best = null, bestLen = 0;
            for (const [op, cfg] of Object.entries(REGISTRY)) {
                for (const kw of (cfg.kw || [])) {
                    if (r.includes(kw) && kw.length > bestLen) { bestLen = kw.length; best = op; }
                }
            }
            if (best === 'control_if' && (r.includes('else') || r.includes('sonst'))) return 'control_if_else';
            return best;
        },

        buildTree(tokens) {
            const root = [];
            const stack = [{ indent: -1, node: null, children: root }];
            for (const t of tokens) {
                const op = this.findOpcode(t.trim);
                if (!op) continue;
                if (op === 'ELSE_MARKER') {
                    if (stack[stack.length-1].node) stack[stack.length-1].node._else = true;
                    continue;
                }
                const node = { op, raw: t.raw, indent: t.indent, children: [], elseChildren: [] };
                while (stack.length > 1 && node.indent <= stack[stack.length-1].indent) stack.pop();
                const top = stack[stack.length-1];
                (top.node?._else ? top.node.elseChildren : top.children).push(node);
                if (REGISTRY[op]?.isC) stack.push({ indent: node.indent, node, children: node.children });
            }
            return root;
        }
    };

    // ================================================================
    // 4. BLOCK BUILDER
    // ================================================================
    class BlockBuilder {
        constructor(projectJSON, targetName) {
            this.proj  = projectJSON;
            this.tgt   = projectJSON.targets.find(t => t.name === targetName)
                      || projectJSON.targets.find(t => !t.isStage)
                      || projectJSON.targets[0];
            if (!this.tgt) throw new Error('Kein Target gefunden.');
            this.blk   = this.tgt.blocks;
            this.vars  = this.tgt.variables;
            this.lists = this.tgt.lists || (this.tgt.lists = {});
            this.stackX = 80;
            this.stacks = 0;
        }

        uid() { return 'sai' + Math.random().toString(36).slice(2, 14); }

        ensureVar(name) {
            const n = (name || 'variable').replace(/[()[\]<>\s]/g, '') || 'variable';
            if (!this.vars[n]) this.vars[n] = [n, 0];
            return n;
        }

        ensureList(name) {
            const n = (name || 'myList').replace(/[()[\]<>\s]/g, '') || 'myList';
            if (!this.lists[n]) this.lists[n] = [n, []];
            return n;
        }

        prim(typeCode, value) {
            return [1, [typeCode, String(value ?? '')]];
        }

        varInput(name, parentId, fallback) {
            const varName = this.ensureVar(name);
            const id = this.uid();
            this.blk[id] = {
                opcode: 'data_variable', next: null, parent: parentId,
                inputs: {}, fields: { VARIABLE: [varName, varName] },
                shadow: false, topLevel: false
            };
            return [3, id, [10, String(fallback ?? '0')]];
        }

        smartInput(raw, typeCode, parentId, fallback) {
            if (raw == null || raw.trim() === '') return this.prim(typeCode, fallback);
            const s = raw.trim();

            if (s.startsWith('(') && s.endsWith(')')) {
                const inner = s.slice(1, -1).trim();
                if (!isNaN(inner)) return this.prim(typeCode, inner);
                return this.prim(10, inner);
            }

            if (s !== '' && !isNaN(s)) return this.prim(typeCode, s);

            return this.prim(10, s);
        }

        // Für Bedingungen: (Variable) → echter Variablen-Block, sonst wie smartInput
        boolOperand(raw, parentId) {
            if (raw == null || raw.trim() === '') return this.prim(10, '0');
            const s = raw.trim();
            // Ist es eine geklammerte Variable? (z.B. (Punkte))
            if (s.startsWith('(') && s.endsWith(')')) {
                const inner = s.slice(1, -1).trim();
                if (inner !== '' && isNaN(inner)) {
                    // Keine reine Zahl → Variable
                    return this.varInput(inner, parentId, '0');
                }
                // Reine Zahl oder leer → als Zahl/Text behandeln
                if (!isNaN(inner)) return this.prim(4, inner);
                return this.prim(10, inner);
            }
            // Keine Klammern: normale smartInput-Logik
            if (s !== '' && !isNaN(s)) return this.prim(4, s);
            return this.prim(10, s);
        }

        menuShadow(inputKey, menuOpcode, fieldKey, value, parentId) {
            const mId = this.uid();
            this.blk[mId] = {
                opcode: menuOpcode, next: null, parent: parentId,
                inputs: {}, fields: { [fieldKey]: [value, null] },
                shadow: true, topLevel: false
            };
            return [1, mId];
        }

        // Bool-Block mit verbesserter Operator-Erkennung und Variablen-Unterstützung
        boolBlock(cond, parentId) {
            if (!cond) return null;
            const c = cond.trim();
            const cl = c.toLowerCase();

            // Einfache Prädikate
            if (cl.includes('touching') || cl.includes('berührt')) {
                const obj = (c.match(/\[([^\]]*)\]/) || [])[1] || '_mouse_';
                const bId = this.uid(), mId = this.uid();
                this.blk[mId] = { opcode: 'sensing_touchingobjectmenu', next: null, parent: bId,
                    inputs: {}, fields: { TOUCHINGOBJECTMENU: [obj, null] }, shadow: true, topLevel: false };
                this.blk[bId] = { opcode: 'sensing_touchingobject', next: null, parent: parentId,
                    inputs: { TOUCHINGOBJECTMENU: [1, mId] }, fields: {}, shadow: false, topLevel: false };
                return bId;
            }
            if (cl.includes('key') && cl.includes('pressed')) {
                const key = (c.match(/\[([^\]]*)\]/) || [])[1] || 'space';
                const bId = this.uid(), mId = this.uid();
                this.blk[mId] = { opcode: 'sensing_keyoptions', next: null, parent: bId,
                    inputs: {}, fields: { KEY_OPTION: [key, null] }, shadow: true, topLevel: false };
                this.blk[bId] = { opcode: 'sensing_keypressed', next: null, parent: parentId,
                    inputs: { KEY_OPTION: [1, mId] }, fields: {}, shadow: false, topLevel: false };
                return bId;
            }
            if (cl.includes('mouse down') || cl.includes('maustaste')) {
                const bId = this.uid();
                this.blk[bId] = { opcode: 'sensing_mousedown', next: null, parent: parentId,
                    inputs: {}, fields: {}, shadow: false, topLevel: false };
                return bId;
            }

            // ----- NEU: Operator außerhalb von Klammern finden -----
            let op = null;
            let opIdx = -1;
            let depth = 0;
            for (let i = 0; i < c.length; i++) {
                const ch = c[i];
                if (ch === '(') depth++;
                else if (ch === ')') depth--;
                else if (depth === 0 && (ch === '>' || ch === '<' || ch === '=')) {
                    op = ch;
                    opIdx = i;
                    break;
                }
            }
            if (!op) return null;

            const left = c.slice(0, opIdx).trim();
            const right = c.slice(opIdx + 1).trim();
            let opcode;
            if (op === '>') opcode = 'operator_gt';
            else if (op === '<') opcode = 'operator_lt';
            else opcode = 'operator_equals';

            const bId = this.uid();
            this.blk[bId] = { opcode, next: null, parent: parentId,
                inputs: {}, fields: {}, shadow: false, topLevel: false };

            // Verwende boolOperand für die Operanden, damit Variablen richtig geparst werden
            this.blk[bId].inputs.OPERAND1 = this.boolOperand(left, bId);
            this.blk[bId].inputs.OPERAND2 = this.boolOperand(right, bId);

            return bId;
        }

        compile(nodes, parentId = null, isSub = false) {
            let first = null, last = null;

            for (const node of nodes) {
                const cfg = REGISTRY[node.op] || {};

                if (!isSub && (cfg.isHat || (last && REGISTRY[this.blk[last]?.opcode]?.isTerm))) {
                    last = null;
                    this.stacks++;
                }

                const id = this.uid();
                const p  = Parser.parts(node.raw);

                const block = {
                    opcode:   node.op,
                    next:     null,
                    parent:   last || parentId,
                    inputs:   {},
                    fields:   {},
                    shadow:   false,
                    topLevel: !parentId && !last,
                };

                if (block.topLevel) {
                    block.x = this.stackX + this.stacks * 490;
                    block.y = 80;
                }

                if (cfg.field) {
                    const val = p.squares[0] || p.rounds[0] || p.quoted || cfg.field[1] || '';
                    block.fields[cfg.field[0]] = [val, null];
                }

                if (cfg.varField) {
                    const varName = this.ensureVar(
                        p.squares[0] || p.rounds[0] || 'meine Variable'
                    );
                    block.fields[cfg.varField] = [varName, varName];
                }

                if (cfg.listField) {
                    const listNameRaw = p.squares.find(s => s) || p.rounds.find(s => s) || 'myList';
                    const listName = this.ensureList(listNameRaw);
                    block.fields[cfg.listField] = [listName, listName];
                }

                if (cfg.isCond) {
                    const condId = this.boolBlock(p.angle, id);
                    if (condId) block.inputs.CONDITION = [2, condId];
                }

                if (cfg.num) {
                    const rPool = [...p.rounds];
                    const sPool = cfg.varField ? p.squares.slice(1) : [...p.squares];

                    cfg.num.forEach(([key, typeCode, def], i) => {
                        const raw = rPool[i] ?? sPool[i] ?? null;
                        block.inputs[key] = this.smartInput(raw, typeCode, id, def);
                    });
                }

                if (cfg.txt) {
                    const rPool = [...p.rounds];
                    const sPool = cfg.varField ? p.squares.slice(1) : [...p.squares];

                    cfg.txt.forEach(([key, def], i) => {
                        const raw = rPool[i] ?? sPool[i] ?? p.quoted ?? null;
                        if (raw == null) {
                            block.inputs[key] = this.prim(10, def);
                            return;
                        }
                        const s = raw.trim();
                        if (s.startsWith('(') && s.endsWith(')')) {
                            const inner = s.slice(1,-1).trim();
                            if (!isNaN(inner) && inner !== '') {
                                block.inputs[key] = this.prim(10, inner);
                            } else if (inner !== '') {
                                block.inputs[key] = this.varInput(inner, id, def);
                            } else {
                                block.inputs[key] = this.prim(10, def);
                            }
                        } else {
                            block.inputs[key] = this.prim(10, s || def);
                        }
                    });

                    if (cfg.numFallback) {
                        for (const [key] of cfg.txt) {
                            const inp = block.inputs[key];
                            if (Array.isArray(inp) && Array.isArray(inp[1]) && inp[1][0] === 10) {
                                const v = inp[1][1];
                                if (v !== '' && !isNaN(v)) inp[1][0] = 4;
                            }
                        }
                    }
                }

                if (cfg.menuInput) {
                    const [inputKey, menuOpcode, fieldKey, def] = cfg.menuInput;
                    const val = p.squares[0] || p.rounds[0] || p.quoted || def;
                    block.inputs[inputKey] = this.menuShadow(inputKey, menuOpcode, fieldKey, val, id);
                }

                this.blk[id] = block;

                if (last && !REGISTRY[this.blk[last]?.opcode]?.isTerm) {
                    this.blk[last].next = id;
                }
                if (!first) first = id;

                if (node.children.length > 0) {
                    const sub = this.compile(node.children, id, true);
                    if (sub) block.inputs.SUBSTACK = [2, sub];
                }
                if (node.elseChildren.length > 0) {
                    const sub2 = this.compile(node.elseChildren, id, true);
                    if (sub2) block.inputs.SUBSTACK2 = [2, sub2];
                }

                last = id;
            }
            return first;
        }
    }

    // ================================================================
    // 5. UI
    // ================================================================
    function injectUI() {
        if (document.getElementById('sai-panel')) return;

        const panel = document.createElement('div');
        panel.id = 'sai-panel';
        panel.style.cssText = `
            position:fixed;top:88px;right:18px;width:358px;
            background:#0a0a0c;border:1.5px solid #4C97FF;border-radius:14px;
            z-index:999999;color:#e0e0f0;font-family:'Courier New',monospace;
            box-shadow:0 12px 48px rgba(76,151,255,.22),inset 0 0 0 1px rgba(255,255,255,.03);
            overflow:hidden;
        `;
        panel.innerHTML = `
          <div id="sai-hdr" style="padding:11px 16px;background:linear-gradient(90deg,#1a3a6e,#4C97FF18);
              border-bottom:1px solid #4C97FF44;font-weight:bold;cursor:move;display:flex;
              justify-content:space-between;align-items:center;user-select:none;font-size:13px;">
            <span style="color:#4C97FF;">▶ SCRATCH AI IMPORTER <span style="color:#555;font-weight:normal;font-size:10px;">v32.2</span></span>
            <div style="display:flex;gap:10px;align-items:center;">
              <span id="sai-dot" title="VM" style="width:8px;height:8px;border-radius:50%;background:#ff4c4c;display:inline-block;flex-shrink:0;"></span>
              <span id="sai-x" style="cursor:pointer;font-size:18px;color:#888;line-height:1;">×</span>
            </div>
          </div>
          <div style="padding:13px;display:flex;flex-direction:column;gap:9px;">
            <div style="font-size:10px;color:#555;letter-spacing:.05em;">SYNTAX: [Variable] (Wert) &lt;Bedingung&gt;</div>
            <textarea id="sai-in" spellcheck="false" style="height:220px;background:#050507;color:#00e87a;
                border:1px solid #1a2535;padding:10px;font-family:'Courier New',monospace;font-size:12px;
                line-height:1.65;border-radius:8px;resize:vertical;outline:none;tab-size:2;"
              placeholder="when green flag clicked&#10;  set [score] to (0)&#10;  forever&#10;    if &lt;(score) > (10)&gt;&#10;      say [Gewonnen!]&#10;    change [score] by (1)&#10;    wait (0.05)"></textarea>
            <button id="sai-run" style="padding:11px;background:linear-gradient(135deg,#1a6bff,#4C97FF);
                color:#fff;border:none;border-radius:8px;cursor:pointer;font-weight:bold;font-size:13px;
                font-family:'Courier New',monospace;letter-spacing:.07em;">BLÖCKE GENERIEREN</button>
            <div style="display:flex;gap:7px;">
              <button id="sai-clr" style="flex:1;padding:8px;background:transparent;color:#ff6060;
                  border:1px solid #ff606044;border-radius:8px;cursor:pointer;font-size:11px;
                  font-family:'Courier New',monospace;">SPRITE LEEREN</button>
              <button id="sai-dbg" style="flex:1;padding:8px;background:transparent;color:#666;
                  border:1px solid #2a2a2a;border-radius:8px;cursor:pointer;font-size:11px;
                  font-family:'Courier New',monospace;">VM DIAGNOSE</button>
            </div>
            <div id="sai-log" style="font-size:10px;color:#555;min-height:15px;line-height:1.5;padding:2px;word-break:break-all;"></div>
          </div>
        `;
        document.body.appendChild(panel);

        let drag=false, ox=0, oy=0;
        document.getElementById('sai-hdr').addEventListener('mousedown', e => {
            drag=true; ox=panel.offsetLeft-e.clientX; oy=panel.offsetTop-e.clientY;
        });
        document.addEventListener('mousemove', e => {
            if (!drag) return;
            panel.style.left = (e.clientX+ox)+'px';
            panel.style.top  = (e.clientY+oy)+'px';
            panel.style.right= 'auto';
        });
        document.addEventListener('mouseup', () => drag=false);
        document.getElementById('sai-x').addEventListener('click', () => panel.remove());

        const log = (msg, col='#555') => {
            const el = document.getElementById('sai-log');
            if (el) el.innerHTML = `<span style="color:${col}">${msg}</span>`;
        };
        const setBtn = (id, txt, bg) => {
            const b = document.getElementById(id);
            if (b) { b.textContent=txt; b.style.background=bg; }
        };

        setInterval(() => {
            const d = document.getElementById('sai-dot');
            if (d) d.style.background = findVM() ? '#00e87a' : '#ff4c4c';
        }, 2000);

        document.getElementById('sai-run').addEventListener('click', async () => {
            const vm = findVM();
            if (!vm) { log('❌ VM nicht gefunden!', '#ff6060'); return; }

            const text = (document.getElementById('sai-in').value || '').trim();
            if (!text) { log('⚠ Kein Input.', '#ffaa00'); return; }

            try {
                log('⏳ Verarbeite…', '#4C97FF');
                setBtn('sai-run', 'LÄDT…', '#1a3a6e');

                const project    = JSON.parse(vm.toJSON());
                const targetName = getTargetName(vm);
                const tree       = Parser.buildTree(Parser.tokenize(text));

                if (!tree.length) {
                    log('⚠ Keine bekannten Blöcke erkannt.', '#ffaa00');
                    setBtn('sai-run', 'BLÖCKE GENERIEREN', 'linear-gradient(135deg,#1a6bff,#4C97FF)');
                    return;
                }

                const builder = new BlockBuilder(project, targetName);
                builder.compile(tree);

                await vm.loadProject(JSON.stringify(project));
                if (typeof vm.emitWorkspaceUpdate === 'function') vm.emitWorkspaceUpdate();

                log(`✅ ${Object.keys(builder.blk).length} Block-Objekte generiert.`, '#00e87a');
                setBtn('sai-run', '✓ ERFOLG!', 'linear-gradient(135deg,#00874a,#00e87a)');
                setTimeout(() => setBtn('sai-run', 'BLÖCKE GENERIEREN', 'linear-gradient(135deg,#1a6bff,#4C97FF)'), 1800);
            } catch (err) {
                console.error('[SAI]', err);
                log('❌ ' + err.message, '#ff6060');
                setBtn('sai-run', '✗ FEHLER', '#6e1a1a');
                setTimeout(() => setBtn('sai-run', 'BLÖCKE GENERIEREN', 'linear-gradient(135deg,#1a6bff,#4C97FF)'), 2200);
            }
        });

        document.getElementById('sai-clr').addEventListener('click', async () => {
            const vm = findVM();
            if (!vm || !confirm('Alle Blöcke & Variablen des aktiven Sprites löschen?')) return;
            try {
                const project = JSON.parse(vm.toJSON());
                const name    = getTargetName(vm);
                const tgt     = project.targets.find(t => t.name === name)
                             || project.targets.find(t => !t.isStage)
                             || project.targets[0];
                if (tgt) { tgt.blocks = {}; tgt.variables = {}; }
                await vm.loadProject(JSON.stringify(project));
                if (typeof vm.emitWorkspaceUpdate === 'function') vm.emitWorkspaceUpdate();
                log('🗑 Sprite geleert.', '#ffaa00');
            } catch (e) { log('❌ ' + e.message, '#ff6060'); }
        });

        document.getElementById('sai-dbg').addEventListener('click', () => {
            console.group('[SAI] v32.2 Diagnose');
            const vm = findVM();
            console.log('VM:', vm ? '✅ gefunden' : '❌ nicht gefunden');
            if (vm) {
                const name = getTargetName(vm);
                console.log('Editing target name:', name);
                try {
                    const proj  = JSON.parse(vm.toJSON());
                    const match = proj.targets.find(t => t.name === name);
                    console.log('JSON-Target:', match ? `✅ "${match.name}"` : '❌ nicht gefunden');
                    console.log('Alle Targets:', proj.targets.map(t => `"${t.name}" (stage:${t.isStage})`).join(', '));
                } catch (e) { console.warn(e); }
            }
            console.groupEnd();
            log('🔍 Diagnose in F12-Konsole', '#888');
        });

        log('Bereit. Syntax: [Variable] (Wert) <Bedingung>', '#444');
    }

    // ================================================================
    // 6. BOOTSTRAP
    // ================================================================
    let tries = 0;
    const poll = setInterval(() => {
        tries++;
        if (findVM()) {
            injectUI();
            clearInterval(poll);
            console.log('[SAI] v32.2 bereit nach', tries, 'Versuchen.');
        } else if (tries > 120) {
            clearInterval(poll);
            injectUI();
            console.warn('[SAI] VM nicht gefunden nach 120 Versuchen, UI trotzdem geöffnet.');
        }
    }, 1000);
})();