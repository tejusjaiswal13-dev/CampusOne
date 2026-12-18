import "dotenv/config";
import {chromium} from "playwright-core";
import request from "supertest";
import {fixture} from "../helpers";
import {mountAI} from "../../server/src/ai/routes";
import {createProvider} from "../../server/src/ai/provider";
const f=fixture();
const browser=await chromium.launch({channel:"msedge"});
try {
 const p=await browser.newPage();
 await p.setContent("<main style='font:24px Arial;padding:30px'>BCA Semester 5<br>Monday 09:30-10:30<br>BCA-503 Computer Networks<br>Dr. Pradeep Kumar | Room B-205</main>");
 const data=(await p.locator("main").screenshot()).toString("base64");
 mountAI(f.server,createProvider());
 const response=await request(f.server.finish()).post("/api/ai/timetable-image").auth(f.token(f.hod),{type:"bearer"}).send({mimeType:"image/png",data});
 if(response.status!==200 || !response.body.text?.includes("BCA-503")) throw Error("OCR sample failed HTTP "+response.status);
 console.log("Live synthetic PNG transcription passed");
} finally {await browser.close();f.store.db.close()}
