import { chromium } from "playwright-core";
import express from "express";
import assert from "node:assert/strict";
const server = express().use(express.static(process.env.PRESENTATION_DIR || "dist-android.local")).listen(0,"127.0.0.1");
const browser = await chromium.launch({channel:"msedge"});
const page = await browser.newPage({viewport:{width:370,height:800}});
page.setDefaultTimeout(7500);
const origin = "http://127.0.0.1:" + server.address().port;
const errors = [];
page.on("pageerror",e=>errors.push(e.message));
page.on("console",e=>{if(e.type()==='error') console.log(e.text().slice(0,180))});
await page.route("**/*",r=> {
  const u = new URL(r.request().url());
  if (u.origin === origin && !u.pathname.startsWith("/api/")) return r.continue();
  errors.push(u.pathname); return r.abort();
});
const click = text => page.getByText(text,{exact:true}).first().click();
const role = async name => {await page.locator(".co-demo-pill:visible").first().click();await page.locator(".fixed").filter({hasText:"Fast Role Switcher"}).getByText(name,{exact:true}).click()};
try {
  await page.goto(origin);
  await role("Prof. R. S. Yadav");
  await page.locator("summary").filter({hasText:"Timetable import"}).click();
  await click("Scan example image");
  await page.getByText(/Image read on device/).waitFor({timeout:50000});
  console.log("OCR:",await page.locator("textarea:visible").first().inputValue());
  await click("Analyse");
  await page.getByText(/2 sessions · Matched faculty: Dr. Pradeep Kumar/).waitFor();
  await click("Approve");
  await page.getByText(/Saved on this device/).first().waitFor();
  await page.reload();
  await role("Aarav Sharma");
  await click("Timetable");
  await page.getByText(/^Mon(day)?$/i).first().click();
  await page.getByText(/Room 205/).first().waitFor();
  console.log("Student OK");
  await role("Dr. Pradeep Kumar");
  await click("Classes");
  await page.getByText(/2 sessions per week/).waitFor();
  await page.getByText(/Room 205/).first().waitFor();
  assert.deepEqual(errors,[]);
  console.log("Faculty OK. No API or external requests.");
} catch(e) {
  console.log((await page.locator("body").innerText()).slice(0,680),errors);
  throw e;
} finally { await browser.close(); server.close(); }
