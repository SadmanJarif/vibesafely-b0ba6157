import fs from "node:fs";
(globalThis as any).__PDFQA = true;
import { exportScanPdf } from "@/lib/scan-pdf";
(globalThis as any).window = undefined;
const findings = [
  { id:"1", title:"Supabase anon key exposed in client bundle", severity:"critical", category:"secrets", location:"https://demo.app/assets/index-8f2a.js", description:"A privileged service key is shipped to the browser. Anyone can read it from the JS bundle and query your database directly, bypassing row level security.", fix_prompts:{plain:"Move the key to a server function and rotate the leaked key immediately."} },
  { id:"2", title:"Row level security disabled on public.profiles", severity:"high", category:"database", location:"public.profiles", description:"The table is readable by anonymous visitors. Every user row, including emails, can be listed by anyone who knows the endpoint." },
  { id:"3", title:"Missing meta description", severity:"medium", category:"seo", location:"/", description:"Without a meta description, search engines invent a snippet from page text. Add a 120-160 character summary." },
  { id:"4", title:"No JSON-LD structured data", severity:"medium", category:"aeo", description:"AI answer engines rely on structured data to describe your product. Without it they guess, often wrongly." },
  { id:"5", title:"12 images missing alt text", severity:"medium", category:"accessibility", description:"Screen reader users hear nothing for these images." },
  { id:"6", title:"Render-blocking stylesheet 214KB", severity:"low", category:"performance", location:"/assets/app.css" },
  { id:"7", title:"Third-party tracker loaded before consent", severity:"low", category:"privacy", description:"Analytics fires on load with no consent gate, which breaks GDPR-style rules in the EU." },
];
await exportScanPdf({ id:"a1b2c3d4-1111", url:"https://demo-vibes.lovable.app", type:"deep", created_at:new Date().toISOString(), results:{ findings }, score:41, grade:"D" });
