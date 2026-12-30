// A picture of a page in the Mac's OWN Safari engine (Playwright's WebKit is a different build and misses things).
//   swiftc -O artifacts/safari-shot.swift -o /tmp/safari-shot
//   echo 'return "ok"' > /tmp/nop.js
//   /tmp/safari-shot "http://localhost:4200/?time=13:30" /tmp/out.png /tmp/nop.js
// The third argument is a script run in the page after 9 s (async; what it returns is printed), then the picture is taken.
import WebKit
import AppKit
let a=CommandLine.arguments
let app=NSApplication.shared; app.setActivationPolicy(.accessory)
let w=WKWebView(frame:NSRect(x:0,y:0,width:1400,height:800))
let win=NSWindow(contentRect:w.frame,styleMask:[.borderless],backing:.buffered,defer:false);win.contentView=w;win.orderBack(nil)
w.load(URLRequest(url:URL(string:a[1])!))
let js=try! String(contentsOfFile:a[3],encoding:.utf8)
DispatchQueue.main.asyncAfter(deadline:.now()+9){
 w.callAsyncJavaScript(js,arguments:[:],in:nil,in:.page){r in print(r)
  w.takeSnapshot(with:nil){i,e in if let i=i,let t=i.tiffRepresentation,let b=NSBitmapImageRep(data:t){try! b.representation(using:.png,properties:[:])!.write(to:URL(fileURLWithPath:a[2]))};exit(0)}}}
app.run()
