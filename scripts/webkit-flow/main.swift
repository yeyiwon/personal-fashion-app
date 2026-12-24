import WebKit
import AppKit
// Browser flow on this Mac's Safari engine (not an iPhone) with a throwaway store: npm run preview:local, then npm run test:webkit
let app = NSApplication.shared; app.setActivationPolicy(.accessory)
let cfg = WKWebViewConfiguration(); let store = UUID(uuidString: "99999999-2222-4333-8444-5555555555ab")!; cfg.websiteDataStore = WKWebsiteDataStore(forIdentifier: store)
let web = WKWebView(frame: NSRect(x: 0, y: 0, width: 390, height: 844), configuration: cfg)
web.customUserAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Mobile/15E148 Safari/604.1"
let win = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 390, height: 844), styleMask: [.borderless], backing: .buffered, defer: false)
win.contentView = web; web.perform(Selector(("_setWindowOcclusionDetectionEnabled:")), with: nil) /* a covered window pauses animations */; win.level = .floating; win.ignoresMouseEvents = true; win.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]; win.orderFrontRegardless(); win.alphaValue = 0.02
let base = ProcessInfo.processInfo.environment["APP_TEST_URL"] ?? "http://127.0.0.1:5199"
let lib = try! String(contentsOfFile: "scripts/webkit-flow/lib.js", encoding: .utf8), photos = "public/media/capsule"
cfg.userContentController.addUserScript(WKUserScript(source: "window.__e=[];addEventListener('error',e=>__e.push(e.message));addEventListener('unhandledrejection',e=>__e.push(String(e.reason)));const F=fetch;window.fetch=(u,o)=>/11434/.test(String(u?.url??u))?Promise.reject(new TypeError('x')):F(u,o);const C=URL.createObjectURL;URL.createObjectURL=b=>{if(b.type==='application/json')window.__backup=b;return C(b)}", injectionTime: .atDocumentStart, forMainFrameOnly: true))
web.configuration.userContentController.addUserScript(cfg.userContentController.userScripts[0])
func b64(_ p: String) -> String { try! Data(contentsOf: URL(fileURLWithPath: photos + "/" + p + ".webp")).base64EncodedString() }
func wait(_ s: Double) async { try? await Task.sleep(nanoseconds: UInt64(s * 1e9)) }
func open(_ r: String, _ sample: Bool = false) async { web.load(URLRequest(url: URL(string: base + "/?x=\(Int.random(in: 1...999999))" + (sample ? "&agent-preview=sample" : "") + "#/" + r)!)); await wait(3) }
var shared = "", failed = 0
func step(_ n: String, _ s: String, _ a: [String: Any] = [:]) async { var a = a; a["G"] = shared
  do { let r = try await web.callAsyncJavaScript(lib + "\n" + s, arguments: a, contentWorld: .page); print("PASS", n, r.map { "\($0)".prefix(200) } ?? "") }
  catch { let m = (error as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? "\(error)"; failed += 1; print("FAIL", n, m); try? FileManager.default.createDirectory(atPath: ".test-output", withIntermediateDirectories: true); if let i = try? await web.takeSnapshot(configuration: WKSnapshotConfiguration()), let t = i.tiffRepresentation, let r = NSBitmapImageRep(data: t) { try? r.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: ".test-output/webkit-\(failed).png")) } }; fflush(stdout) }
Task { @MainActor in
  await web.configuration.websiteDataStore.removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: .distantPast)
  for (f, k) in [("shirt", "상의"), ("trouser", "하의"), ("loafer", "신발"), ("trench", "아우터")] { await open("closet"); await step("등록 " + k, "await reg();await pick(d);await lifted();await kind(k);const s=await db();return s.g.length+'벌 사진 '+s.i.length", ["d": b64(f), "k": k]) }
  shared = (try? await web.callAsyncJavaScript(lib + "\nreturn (await db()).g.map(x=>x.id).join()", arguments: [:], contentWorld: .page) as? String) ?? ""
  await open("closet"); await step("중복 사진 막기", "await reg();await pick(d);await until(()=>$('.wc-duplicate'));const b=btn('내 옷장에 추가');if(!b.disabled)throw Error('enabled');if((await db()).g.length!==4)throw Error('added')", ["d": b64("shirt")])
  await open("closet"); await step("착용 기록 준비", "const d=new Date(Date.now()-864e5).toISOString().slice(0,10);set('look.wear',[{id:'w1',date:d,name:'x',note:'',garmentIds:G.split(',').slice(0,2)}]);set('garment',G.split(',')[0])")
  await open("garment"); await step("이름 수정", "await tap('의류 더보기');await text('의류 정보 수정');const i=await until(()=>[...document.querySelectorAll('label')].find(l=>/의류 이름/.test(l.textContent))?.querySelector('input'));Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'검수 셔츠');i.dispatchEvent(new Event('input',{bubbles:true}));await tap('변경 저장');await until(async()=>(await db()).g[0].name==='검수 셔츠')")
  await open("garment"); await step("기록 있는 옷 삭제 → 보관", "await tap('의류 더보기');await text('의류 삭제');await tap('삭제하기');await until(async()=>(await db()).g[0].ownership==='archived')")
  await open("closet"); await step("일괄 삭제", "const g=G.split(',');await tap('옷장 도구');await tap('여러 벌 삭제');for(const i of [1,3]){(await until(()=>[...document.querySelectorAll('[data-piece-id=\"'+g[i]+'\"]')].find(x=>x.offsetWidth))).click();await sleep(400)}await tap('2벌 삭제');await tap('2벌 삭제하기');await until(async()=>{const s=await db();return s.g.length===3&&s.i.length===3&&s.g[1].ownership==='archived'})")
  await open("closet"); await step("다시 열어도 유지", "const s=await db();if(s.g.length!==3||s.g[0].name!=='검수 셔츠')throw Error('lost');return document.querySelector('#root').innerText.match(/\\d+벌/)[0]")
  await open("data"); await step("백업 → 비우기 → 복원", "await tap('사진과 코디 내보내기');const b=await until(()=>window.__backup);const before=await db();await clear();await file('옷장 백업 파일',new File([b],'b.json',{type:'application/json'}));await until(async()=>(await db()).g.length===3);const s=await db();if(JSON.stringify(s)!==JSON.stringify(before))throw Error('differs');return b.size+' bytes'")
  await open("data"); await step("깨진 백업 거절", "await tap('사진과 코디 내보내기');const j=JSON.parse(await (await until(()=>window.__backup)).text());j.personal={...j.personal,'look.journeys':[null]};await file('옷장 백업 파일',new File([JSON.stringify(j)],'b.json',{type:'application/json'}));await until(()=>/복원을 취소했어요/.test(document.body.innerText))")
  await open("closet", true); await step("배색 답변", "await ask('네이비 니트 배색 보여줘');await until(()=>$('.block-palette button'))")
  await open("home"); await open("closet", true); await step("규칙 답변 표시", "await ask('내일 출근할 때 입을 단정한 코디');await until(()=>/규칙으로 계산한 답/.test(document.body.innerText)&&$('.answer-block'))")
  for r in ["home", "closet", "direct", "wear", "saved", "travel", "account", "wardrobe-analysis"] { await open(r, true); await step("화면 " + r, "if(document.documentElement.scrollWidth>innerWidth)throw Error('overflow');if(__e.length)throw Error(__e.join());if($('#root').innerText.length<15)throw Error('blank')") }
  await web.configuration.websiteDataStore.removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: .distantPast)
  print(failed == 0 ? "all WebKit steps passed" : "\(failed) failed"); exit(failed == 0 ? 0 : 1)
}
app.run()
