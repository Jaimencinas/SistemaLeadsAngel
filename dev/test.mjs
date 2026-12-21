// Prueba de extremo a extremo en un navegador (Playwright) contra dev/server.mjs (Airtable simulado).
//   node dev/server.mjs &   y luego   NODE_PATH=... node dev/test.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const URL = process.env.URL || "http://localhost:8888";
const out = process.env.SHOTS || "/tmp/shots";
fs.mkdirSync(out, { recursive: true });

const errors = [];
const ok = (c, m) => { if (!c) { errors.push(m); console.log("✗", m); } else console.log("✓", m); };
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
page.on("pageerror", e => errors.push("JS: " + e.message));
page.on("console", m => { if (m.type() === "error" && !/fonts\.g|cdn\.sheetjs|Failed to load resource/.test(m.text())) errors.push("console: " + m.text()); });
page.on("dialog", d => d.accept());

async function login(code) {
  await page.goto(URL); await page.evaluate(() => localStorage.clear()); await page.goto(URL);
  await page.fill("#codeIn", code); await page.waitForSelector("#app:not(.hidden)"); await page.waitForTimeout(400);
}

// ---------- comercial ----------
await login("222222");
ok(await page.textContent("#meName") === "Ángel", "entra Ángel con su código");
ok(await page.isHidden('[data-v="ajustes"]'), "el comercial no ve Ajustes");
ok((await page.$$(".cal .ev")).length > 0, "calendario con acciones por día");
await page.screenshot({ path: out + "/1-calendario.png", fullPage: true });
// arrastrar una acción a otro día cambia su fecha
const mv = await page.evaluate(() => { const e = document.querySelector(".cal .ev[data-ev]"); const id = e.dataset.ev; const cells = [...document.querySelectorAll(".cal-d")]; const target = cells.find(c => c.dataset.day !== __CRM.leads.find(l => l.id === id).accionFecha && !c.classList.contains("out")); const dt = new DataTransfer();
  e.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer: dt })); target.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt })); return [id, target.dataset.day]; });
await page.waitForTimeout(700);
ok(await page.evaluate(([id, d]) => __CRM.leads.find(l => l.id === id).accionFecha === d, mv), "arrastrar en el calendario reprograma la acción");
// contador: solo acciones pendientes (hoy, futuras o atrasadas)
const cnt = await page.evaluate(() => __CRM.leads.filter(l => ["Nuevo","Contactado","Interesado","Presupuesto enviado","Negociación"].includes(l.estado) && l.accion && l.accionFecha).length);
ok(await page.textContent("#cntCal") === String(cnt), "el contador del Calendario cuenta solo acciones pendientes (" + cnt + ")");
// hora: poner una acción hoy a las 10:30 y verla en su franja de la vista semanal
const hid = await page.evaluate(() => __CRM.leads.find(l => l.accion).id);
await page.evaluate(id => document.querySelector(`.ev[data-open="${id}"]`)?.click(), hid);
await page.waitForSelector("#dnBox:not(.hidden)");
ok(true, "al abrir una acción desde el calendario aparece «Marcar como hecha»");
await page.click("#naOpen"); await page.waitForSelector("#naHor");
await page.click('[data-dates="na"] button[data-n="0"]'); await page.fill("#naHor", "10:30"); await page.click("#naSave"); await page.waitForTimeout(700); await page.click("#drX");
// marcar como hecha desde el calendario y crear la siguiente para mañana a las 11:00
const did = await page.evaluate(() => __CRM.leads.find(l => l.accion && l.accionFecha && l.estado !== "Nuevo" && !l.accionHora).id);
const before = await page.evaluate(id => __CRM.leads.find(l => l.id === id).acts.length, did);
await page.evaluate(id => document.querySelector(`.ev[data-ev="${id}"]`).click(), did);
await page.waitForSelector("#dnBox:not(.hidden)");
await page.fill("#dnX", "Hablado con compras, piden catálogo"); await page.selectOption("#dnR", "Interesado");
await page.selectOption("#dnAcc", "Email"); await page.click('[data-dates="dn"] button[data-n="1"]'); await page.fill("#dnHor", "11:00");
await page.click("#dnSave"); await page.waitForTimeout(900);
const dn = await page.evaluate(([id, b]) => { const l = __CRM.leads.find(x => x.id === id); return { a: l.accion, h: l.accionHora, f: l.accionFecha, n: l.acts.length - b, t: l.acts[0].texto }; }, [did, before]);
ok(dn.a === "Email" && dn.h === "11:00" && dn.f > new Date().toISOString().slice(0, 10) && dn.n >= 1 && /catálogo/.test(dn.t), "«Marcar como hecha» guarda el comentario y crea la siguiente acción otro día " + JSON.stringify(dn));
await page.click("#drX").catch(() => {});
ok(await page.evaluate(([id, d]) => { const e = document.querySelector(`.ev[data-ev="${id}"]`); return !!e && e.closest(".cal-d").dataset.day === d; }, [did, dn.f]), "la acción hecha sale del día y la nueva aparece en su día del calendario");
// hecha sin siguiente acción: desaparece del calendario
await page.evaluate(id => document.querySelector(`.ev[data-ev="${id}"]`).click(), did);
await page.waitForSelector("#dnBox:not(.hidden)"); await page.fill("#dnX", "Enviado"); await page.click("#dnSave"); await page.waitForTimeout(900); await page.click("#drX").catch(() => {});
ok(await page.evaluate(id => !document.querySelector(`.ev[data-ev="${id}"]`) && !__CRM.leads.find(l => l.id === id).accion, did), "hecha sin siguiente: se quita del calendario");
await page.click('#calMode button[data-val="semana"]'); await page.waitForTimeout(200);
ok(await page.evaluate(id => !!document.querySelector(`.calt-c.slot[data-hour="10:00"] .ev[data-ev="${id}"]`), hid), "la acción con hora sale en su franja (10:00) de la semana");
// arrastrar a otra franja horaria
await page.evaluate(id => { const e = document.querySelector(`.ev[data-ev="${id}"]`); const day = e.closest(".slot").dataset.day; const target = document.querySelector(`.calt-c.slot[data-day="${day}"][data-hour="16:00"]`); const dt = new DataTransfer();
  e.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer: dt })); target.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt })); }, hid);
await page.waitForTimeout(700);
ok(await page.evaluate(id => __CRM.leads.find(l => l.id === id).accionHora === "16:00", hid), "arrastrar a otra hora cambia la hora");
await page.check("#calNoWe"); await page.waitForTimeout(200);
ok((await page.$$(".calt-c.hd")).length === 6, "ocultar fin de semana deja lunes a viernes");
await page.screenshot({ path: out + "/1b-semana.png" });
await page.uncheck("#calNoWe");
await page.click('[data-alert="late"]'); await page.waitForSelector("#alList"); await page.click(".modal [data-x]");

// alta rápida con duplicado
await page.click("#newBtn");
await page.fill("#qEmp", "Talleres García");
await page.fill("#qTel", "+34 911 08 08 08");
await page.waitForSelector(".dupbox", { timeout: 4000 });
ok(/Flexicar/.test(await page.textContent(".dupbox")), "detecta duplicado por teléfono");
await page.fill("#qTel", "600 123 456"); await page.waitForTimeout(700);
await page.fill("#qCon", "Paco García");
await page.click('#qLin button[data-val="Plomo"]');
await page.selectOption("#qTipo", "Taller");
await page.selectOption("#qOri", "WhatsApp");
await page.screenshot({ path: out + "/2-alta.png" });
await page.click("#qSave");
await page.waitForSelector(".drawer"); await page.waitForTimeout(500);
ok(/Talleres García/.test(await page.textContent(".dr-h h2")), "lead creado y abierto");

// registrar actividad con siguiente paso
await page.click('#actT button[data-v="Llamada"]');
await page.selectOption("#actR", "Interesado");
await page.fill("#actX", "Quiere 10 baterías AGM 70Ah para la flota, pide precio.");
await page.selectOption("#acAcc", "Enviar presupuesto");
await page.click('[data-dates="ac"] button[data-n="1"]');
await page.click("#actSave"); await page.waitForTimeout(900);
const st = await page.evaluate(() => { const l = __CRM.leads.find(x => x.empresa === "Talleres García"); return { e: l.estado, a: l.accion, n: l.acts.length, pc: !!l.primerContacto }; });
ok(st.e === "Contactado" && st.a === "Enviar presupuesto" && st.n >= 1 && st.pc, "actividad guarda historial, pasa a Contactado y fija próxima acción " + JSON.stringify(st));
await page.screenshot({ path: out + "/3-ficha-seguimiento.png", fullPage: true });

// ficha: añadir contacto y producto
await page.click('.dr-tabs button[data-t="ficha"]');
await page.click("#addC");
const rows = await page.$$(".ct"); const last = rows[rows.length - 1];
await (await last.$('[data-k="nombre"]')).fill("Lucía (compras)");
await (await last.$('[data-k="email"]')).fill("lucia@tallergarcia.es");
await page.click('#fProd [data-p="Plomo · Start-Stop (EFB/AGM)"]');
await page.click('#fMar [data-b="Tudor"]');
await page.fill("#fVal", "1800");
await page.click("#fSave"); await page.waitForTimeout(1200);
const f = await page.evaluate(() => { const l = __CRM.leads.find(x => x.empresa === "Talleres García"); return { c: l.contacts.length, p: l.productos, m: l.marcas, v: l.valor }; });
ok(f.c === 2 && f.p.length === 1 && f.m[0] === "Tudor" && f.v === 1800, "ficha guarda contactos, productos, marca y valor " + JSON.stringify(f));
await page.screenshot({ path: out + "/4-ficha.png", fullPage: true });
await page.click("#drX");

// kanban: arrastrar a Perdido
await page.click('[data-v="embudo"]'); await page.waitForTimeout(300);
await page.screenshot({ path: out + "/5-embudo.png" });
await page.evaluate(() => { const c = [...document.querySelectorAll(".kc")].find(x => x.textContent.includes("Talleres García")); const col = document.querySelector('.col[data-st="Perdido"]'); const dt = new DataTransfer();
  c.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer: dt })); col.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: dt })); col.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt })); c.dispatchEvent(new DragEvent("dragend", { bubbles: true, dataTransfer: dt })); });
await page.waitForSelector("#lossT");
await page.click('#lossT button[data-v="Precio"]'); await page.click("#lossOk"); await page.waitForTimeout(900);
const lo = await page.evaluate(() => { const l = __CRM.leads.find(x => x.empresa === "Talleres García"); return { e: l.estado, m: l.motivo, c: l.cierre }; });
ok(lo.e === "Perdido" && lo.m === "Precio" && lo.c, "arrastrar a Perdido pide motivo y cierra " + JSON.stringify(lo));

// cambios de diciembre: clasificación rápida, línea exacta en filtros y lo reciente arriba en el Embudo
await page.click('[data-v="embudo"]'); await page.waitForTimeout(200);
await page.click('.col[data-st="Nuevo"] .kc:last-child'); await page.waitForSelector("#qcTipo");
const nm = await page.textContent(".dr-h h2");
await page.selectOption("#qcTipo", "Concesionario"); await page.waitForTimeout(700);
await page.click('#qcLinea button[data-val="Litio"]'); await page.waitForTimeout(700);
const qc = await page.evaluate(n => { const l = __CRM.leads.find(x => x.empresa === n); return [l.tipo, l.linea]; }, nm);
ok(qc[0] === "Concesionario" && qc[1] === "Litio", "clasificación rápida guarda tipo y línea " + JSON.stringify(qc));
await page.click("#drX"); await page.waitForTimeout(200);
ok((await page.textContent('.col[data-st="Nuevo"] .kc:first-child .t')) === nm, "el lead recién tocado sube arriba de su columna");
await page.click('#filters .seg button[data-val="Plomo"]'); await page.waitForTimeout(200);
ok(await page.evaluate(() => [...document.querySelectorAll(".kc .pill.ln-Ambas, .kc .pill.ln-Litio")].length === 0), "filtro Plomo muestra solo Plomo");
await page.click("[data-clear]"); await page.waitForTimeout(200);
// ficha: productos de litio y plomo -> Ambas
await page.click('.col[data-st="Nuevo"] .kc:first-child'); await page.click('.dr-tabs button[data-t="ficha"]');
await page.click('#fProd [data-p="Plomo · Coche"]'); await page.waitForTimeout(100);
ok(await page.getAttribute('#fLinea button.on', "data-val") === "Plomo", "solo productos de plomo -> línea Plomo");
await page.click('#fProd [data-p="Litio · Celdas"]'); await page.waitForTimeout(100);
ok(await page.getAttribute('#fLinea button.on', "data-val") === "Ambas", "con productos de litio y plomo la línea pasa a Ambas");
await page.click("#fSave"); await page.waitForTimeout(800); await page.click("#drX").catch(() => {});

// lista + exportaciones
await page.click('[data-v="lista"]'); await page.waitForTimeout(300);
await page.selectOption('[data-f="tipo"]', "Vehículos de ocasión"); await page.waitForTimeout(300);
ok((await page.$$(".tbl tbody tr")).length === 1, "filtro por tipo en la Lista");
await page.click("[data-clear]"); await page.waitForTimeout(200);
let [dl] = await Promise.all([page.waitForEvent("download"), page.click("#csvBtn")]);
const csv = fs.readFileSync(await dl.path(), "utf8");
ok(csv.startsWith("﻿Empresa;") && csv.split("\r\n").length > 3, "exporta CSV para Excel");
[dl] = await Promise.all([page.waitForEvent("download"), page.click("#pdfBtn")]);
const pdf = fs.readFileSync(await dl.path());
ok(pdf.slice(0, 5).toString() === "%PDF-", "genera PDF de cartera (" + pdf.length + " bytes)");
fs.writeFileSync(out + "/cartera.pdf", pdf);
await page.screenshot({ path: out + "/6-lista.png" });

// resultados
await page.click('[data-v="resultados"]'); await page.waitForTimeout(300);
ok((await page.$$("#v-resultados .bar-r")).length >= 6, "panel de resultados");
await page.screenshot({ path: out + "/7-resultados.png", fullPage: true });

// ---------- administrador ----------
await login("111111");
ok(await page.isVisible('[data-v="ajustes"]'), "el administrador ve Ajustes");
await page.click('[data-v="ajustes"]');
await page.fill("#nuName", "Marta"); await page.fill("#nuCode", "333333"); await page.click("#nuSave"); await page.waitForTimeout(800);
ok(await page.evaluate(() => __CRM.users.some(u => u.name === "Marta")), "añade un comercial nuevo");
// listas editables: renombrar «Taller» y añadir una opción
await page.selectOption("#lsKey", "TYPES"); await page.waitForTimeout(200);
await page.fill('#lsRows input[data-old="Taller"]', "Taller mecánico");
await page.click("#lsAdd"); await page.fill("#lsRows .row:last-child input", "Gasolinera");
await page.click("#lsSave"); await page.waitForTimeout(1200);
const ls = await page.evaluate(() => ({ t: __CRM.L.TYPES.includes("Taller mecánico") && __CRM.L.TYPES.includes("Gasolinera") && !__CRM.L.TYPES.includes("Taller"), l: __CRM.leads.filter(l => l.tipo === "Taller").length, n: __CRM.leads.filter(l => l.tipo === "Taller mecánico").length }));
ok(ls.t && ls.l === 0 && ls.n >= 1, "editar lista de tipos de cliente y renombrar en los leads " + JSON.stringify(ls));
await page.screenshot({ path: out + "/8b-listas.png", fullPage: true });
// asignar tareas de la semana
await page.click('[data-v="tareas"]'); await page.click("#tNew"); await page.waitForSelector("#aList");
await page.fill("#aQ", "Kiloutou"); await page.check('#aList input[type=checkbox]');
await page.fill("#aQ", "Flexicar"); await page.check('#aList input[type=checkbox]');
await page.click('#aAcc button[data-v="Visita"]'); await page.fill("#aIns", "Presentar gama AGM");
await page.click("#aOk"); await page.waitForTimeout(1200);
ok(await page.evaluate(() => __CRM.tasks.filter(t => t.estado === "Pendiente" && t.tipo === "Visita").length) === 2, "asigna 2 tareas semanales");
// una llamada más para ver la agrupación por tipo
await page.click("#tNew"); await page.waitForSelector("#aList"); await page.fill("#aQ", "Fraikin"); await page.check('#aList input[type=checkbox]'); await page.click("#aOk"); await page.waitForTimeout(1200);
const grp = await page.$$eval("#v-tareas .sec-h.grp", h => h.map(x => x.textContent.trim()));
ok(grp.some(g => /Llamadas · 1/.test(g)) && grp.some(g => /Visitas · 2/.test(g)), "tareas agrupadas por tipo de acción " + JSON.stringify(grp));
await page.screenshot({ path: out + "/8c-tareas-admin.png", fullPage: true });
await page.click('[data-v="ajustes"]'); await page.waitForTimeout(200);
// importar CSV
const csvIn = "Empresa;Contacto;Teléfono;Email;Sector;Valor\nTalleres Norte;Juan;611222333;juan@norte.es;Taller;2500\nFlexicar Bis;Ana;+34 911 08 08 08;;Concesionario;9000\n";
fs.writeFileSync("/tmp/imp.csv", csvIn);
await page.setInputFiles("#impFile", "/tmp/imp.csv"); await page.waitForSelector("#impGo");
await page.screenshot({ path: out + "/8-importar.png", fullPage: true });
ok(/1 posibles duplicados/.test(await page.textContent("#impMsg")), "vista previa detecta el duplicado");
await page.click("#impGo"); await page.waitForTimeout(1500);
const imp = await page.evaluate(() => ({ n: __CRM.leads.some(l => l.empresa === "Talleres Norte" && l.tipo === "Taller mecánico" && l.valor === 2500 && l.contacts[0]?.tel === "611222333"), d: __CRM.leads.some(l => l.empresa === "Flexicar Bis") }));
ok(imp.n && !imp.d, "importa y salta el duplicado " + JSON.stringify(imp));
// Ángel completa una tarea
await login("222222");
ok(await page.textContent("#cntTar") === "3", "el comercial ve 3 tareas pendientes");
await page.click('[data-v="tareas"]'); await page.waitForSelector("[data-done]");
await page.click("[data-done]"); await page.waitForSelector("#cCom");
await page.click("#cOk"); await page.waitForTimeout(200);
ok(/comentario/i.test(await page.textContent("#cErr")), "completar exige comentario");
await page.fill("#cCom", "Visitado. Interesados en 20 AGM, piden precio.");
await page.selectOption("#cRes", "Interesado"); await page.selectOption("#cLead", "Interesado");
await page.selectOption("#cnAcc", "Enviar presupuesto"); await page.click('[data-dates="cn"] button[data-n="1"]');
await page.click("#cOk"); await page.waitForTimeout(1300);
const tk = await page.evaluate(() => { const t = __CRM.tasks.find(t => t.estado === "Hecha"); const l = t && __CRM.leads.find(x => x.id === t.lead); return t && { c: t.comentario, e: l.estado, a: l.accion, h: l.acts.some(a => ({ Llamar: "Llamada", Visita: "Visita" })[t.tipo] === a.tipo && /AGM/.test(a.texto)) }; });
ok(tk && tk.e === "Interesado" && tk.a === "Enviar presupuesto" && tk.h, "completar tarea documenta en el historial y fija la próxima acción " + JSON.stringify(tk));
await page.screenshot({ path: out + "/8d-tareas-comercial.png", fullPage: true });
let [tdl] = await Promise.all([page.waitForEvent("download"), page.click("#tPdf")]);
const tpdf = fs.readFileSync(await tdl.path());
ok(tpdf.slice(0, 5).toString() === "%PDF-" && tpdf.length > 1500, "PDF resumen de tareas (" + tpdf.length + " bytes)");
fs.writeFileSync(out + "/resumen-tareas.pdf", tpdf);

// comercial nuevo solo ve lo suyo
await login("333333");
ok(await page.evaluate(() => __CRM.leads.length) === 0, "Marta no ve los leads de Ángel");

// móvil
await page.setViewportSize({ width: 390, height: 840 }); await login("222222");
await page.screenshot({ path: out + "/9-movil.png", fullPage: false });

await browser.close();
console.log(errors.length ? "\nERRORES:\n" + errors.join("\n") : "\nTodo correcto.");
process.exit(errors.length ? 1 : 0);
