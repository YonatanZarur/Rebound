import Cocoa
import WebKit
import UniformTypeIdentifiers

let app = NSApplication.shared
final class Host: NSObject, NSApplicationDelegate, WKScriptMessageHandlerWithReply, WKUIDelegate {
    var window: NSWindow!
    var view: WKWebView!
    let files = FileManager.default
    let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Rebound",isDirectory:true)
    let web = Bundle.main.resourceURL!.appendingPathComponent("Web",isDirectory:true)
    let network: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.timeoutIntervalForRequest = 12
        c.timeoutIntervalForResource = 18
        c.httpShouldSetCookies = false
        return URLSession(configuration:c)
    }()
    func applicationDidFinishLaunching(_ note: Notification) {
        try? files.createDirectory(at:base,withIntermediateDirectories:true)
        let main = NSMenu()
        func menu(_ name:String, _ items:[(String,Selector?,String)]) {
            let item = NSMenuItem()
            let sub = NSMenu(title:name)
            item.submenu = sub
            main.addItem(item)
            for (label,sel,key) in items {
                if label.isEmpty { sub.addItem(.separator()) }
                else { sub.addItem(withTitle:label, action:sel, keyEquivalent:key) }
            }
        }
        menu("Rebound",[("About Rebound",#selector(NSApplication.orderFrontStandardAboutPanel(_:)),""),("",nil,""),("Hide Rebound",#selector(NSApplication.hide(_:)),"h"),("Quit Rebound",#selector(NSApplication.terminate(_:)),"q")])
        menu("File",[("Find Stock…",#selector(findStock),"k"),("Save Strategy…",#selector(save),"s"),("Import CSV…",#selector(load),"i"),("Export Trades…",#selector(exportLog),"e"),("",nil,""),("Close Window",#selector(NSWindow.performClose(_:)),"w")])
        menu("Edit",[("Undo",Selector(("undo:")),"z"),("Redo",Selector(("redo:")),"Z"),("",nil,""),("Cut",#selector(NSText.cut(_:)),"x"),("Copy",#selector(NSText.copy(_:)),"c"),("Paste",#selector(NSText.paste(_:)),"v"),("Select All",#selector(NSText.selectAll(_:)),"a")])
        menu("Window",[("Minimize",#selector(NSWindow.performMiniaturize(_:)),"m"),("Zoom",#selector(NSWindow.performZoom(_:)),"")])
        menu("Help",[("How Rebound Works",#selector(help),"?")])
        app.mainMenu = main
        app.appearance=NSAppearance(named:.aqua)
        let frame=NSScreen.main?.visibleFrame ?? NSRect(x:0,y:0,width:1280,height:830)
        let rect=NSRect(x:0,y:0,width:min(1250,frame.width-24),height:min(870,frame.height-24))
        window=NSWindow(contentRect:rect,styleMask:[.titled,.closable,.resizable,.miniaturizable,.fullSizeContentView],backing:.buffered,defer:false)
        window.title="Rebound"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.backgroundColor = .white
        window.minSize=NSSize(width:960,height:610)
        window.isReleasedWhenClosed=false
        window.center()
        window.setFrameAutosaveName("ReboundMain")
        let config=WKWebViewConfiguration()
        config.userContentController.addScriptMessageHandler(self,contentWorld:.page,name:"native")
        config.preferences.isTextInteractionEnabled=true
        view=WKWebView(frame:rect,configuration:config)
        view.uiDelegate=self
        window.contentView=view
        view.loadFileURL(web.appendingPathComponent("index.html"), allowingReadAccessTo:web)
        window.makeKeyAndOrderFront(nil)
        app.activate(ignoringOtherApps:true)
        #if QA
        DispatchQueue.main.asyncAfter(deadline:.now()+2){self.snapshot()}
        #endif
    }
    #if QA
    func snapshot(){
        let script=ProcessInfo.processInfo.environment["QA_JS"] ?? "document.body.innerText"
        view.evaluateJavaScript(script){ result,error in
            print(result ?? "nil",error ?? "")
            DispatchQueue.main.asyncAfter(deadline:.now()+0.6) {
                let options=WKSnapshotConfiguration()
                options.snapshotWidth=NSNumber(value:self.view.bounds.width / (self.window.backingScaleFactor))
                self.view.takeSnapshot(with:options){img,err in
                    if let data=img?.tiffRepresentation, let png=NSBitmapImageRep(data:data)?.representation(using:.png,properties:[:]) {
                        try? png.write(to:URL(fileURLWithPath:FileManager.default.currentDirectoryPath+"/work/snapshot.png"))
                    }
                    app.terminate(nil)
                }
            }
        }
    }
    #endif
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool {true}
    func trigger(_ id:String){view.evaluateJavaScript("if(!document.querySelector('dialog[open]')) document.getElementById('\(id)').click();")}
    @objc func findStock(){trigger("stock")}
    @objc func save(){trigger("save")}
    @objc func load(){view.evaluateJavaScript("if(!document.querySelector('dialog[open]')) window.importCSV();")}
    @objc func exportLog(){trigger("export")}
    @objc func help(){trigger("help")}
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage, replyHandler reply: @escaping (Any?,String?) -> Void){
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url?.isFileURL==true,
              let msg=message.body as? [String:Any], let op=msg["op"] as? String else {reply(nil,"Unrecognized request");return}
        let symbol=msg["symbol"] as? String ?? ""
        if ["read","download","news","cache","export","intraday","minuteCache","minuteSave"].contains(op) && symbol.range(of:"^[A-Z][A-Z0-9.-]{0,14}$",options:.regularExpression)==nil {reply(nil,"Check the ticker.");return}
        let cache=base.appendingPathComponent(symbol+".json")
        let state=base.appendingPathComponent("settings-v1.json")
        do{
            switch op{
            case "minuteCache":
                let local=base.appendingPathComponent("intraday-"+symbol+".data")
                let bundled=web.appendingPathComponent("spy-intraday.json")
                reply((try? String(contentsOf:local,encoding:.utf8)) ?? (symbol=="SPY" ? (try? String(contentsOf:bundled,encoding:.utf8)) ?? "" : ""),nil)
            case "minuteSave":
                guard let str=msg["text"] as? String else { reply(nil,"Missing history");return }
                #if !QA
                try str.write(to:base.appendingPathComponent("intraday-"+symbol+".data"),atomically:true,encoding:.utf8)
                #endif
                reply(true,nil)
            case "intraday":fetch(symbol,1,reply,true)
            case "state":reply((try? String(contentsOf:state,encoding:.utf8)) ?? "",nil)
            case "read":
                let raw=web.appendingPathComponent(symbol+".json")
                reply((try? String(contentsOf:cache,encoding:.utf8)) ?? (try? String(contentsOf:raw,encoding:.utf8)) ?? "",nil)
            case "save","cache":
                guard let str=msg["text"] as? String else{reply(nil,"Missing data");return}
                #if !QA
                try str.write(to:op=="save" ? state : cache,atomically:true,encoding:.utf8)
                #endif
                reply(true,nil)
            case "news":
                guard !symbol.hasSuffix("-CSV") else {reply(nil,"Local data only");return}
                var req=URLRequest(url:URL(string:"https://query1.finance.yahoo.com/v1/finance/search?q=\(symbol)&newsCount=20&quotesCount=0")!)
                req.setValue("Mozilla/5.0",forHTTPHeaderField:"User-Agent")
                network.dataTask(with:req){d,response,_ in
                    DispatchQueue.main.async {
                        if (response as? HTTPURLResponse)?.statusCode==200,let d=d,d.count<1500000,let text=String(data:d,encoding:.utf8){reply(text,nil)}
                        else {reply(nil,"News unavailable")}
                    }
                }.resume()
            case "article":
                guard let raw=msg["url"] as? String,let url=URL(string:raw),url.scheme=="https",url.user==nil,url.password==nil,url.port==nil,
                    let host=url.host,["finance.yahoo.com","www.financialjuice.com"].contains(host) else {reply(nil,"Unsupported news link");return}
                #if !QA
                NSWorkspace.shared.open(url)
                #endif
                reply(true,nil)
            case "currency":
                let instruments=["FX-EURUSD":"EURUSD=X","FX-GBPUSD":"GBPUSD=X","FX-USDJPY":"JPY=X","DX-Y.NYB":"DX-Y.NYB"]
                guard let ticker=instruments[symbol] else {reply(nil,"Unknown currency");return}
                fetch(ticker,1,reply)
            case "download": fetch(symbol,1,reply)
            case "import":
                let panel=NSOpenPanel()
                panel.allowedContentTypes=[.commaSeparatedText]
                panel.beginSheetModal(for:window){response in
                    guard response == .OK, let url=panel.url else { reply("",nil);return }
                    if let size=try? url.resourceValues(forKeys:[.fileSizeKey]).fileSize,size<=8000000,let str=try? String(contentsOf:url,encoding:.utf8),!str.isEmpty{reply(str,nil)}
                    else {reply(nil,"Use a UTF-8 CSV under 8 MB.")}
                }
            case "export":
                let panel=NSSavePanel()
                panel.allowedContentTypes=[.commaSeparatedText]
                panel.nameFieldStringValue=symbol+" trades.csv"
                panel.beginSheetModal(for:window){response in
                    guard response == .OK,let url=panel.url,let text=msg["text"] as? String else{reply(false,nil);return}
                    do { try text.write(to:url,atomically:true,encoding:.utf8); reply(true,nil) } catch {reply(nil,error.localizedDescription)}
                }
            case "drag":
                if let e=NSApp.currentEvent,e.type == .leftMouseDown {window.performDrag(with:e)}
                reply(true,nil)
            case "zoom":window.performZoom(nil);reply(true,nil)
            default: reply(nil,"Unknown operation")
            }
        } catch {reply(nil,error.localizedDescription)}
    }
    func fetch(_ s:String,_ attempt:Int,_ reply:@escaping(Any?,String?)->Void,_ intraday:Bool=false){
        let host=attempt==1 ? "query2" : "query1"
        let query=intraday ? "interval=5m&range=60d" : "interval=1d&range=5y"
        var req=URLRequest(url:URL(string:"https://\(host).finance.yahoo.com/v8/finance/chart/\(s)?\(query)")!)
        req.setValue("Mozilla/5.0",forHTTPHeaderField:"User-Agent")
        network.dataTask(with:req){data,response,error in
            DispatchQueue.main.async {
                let code=(response as? HTTPURLResponse)?.statusCode
                if code==200,let d=data,d.count<4000000,let text=String(data:d,encoding:.utf8){reply(text,nil)}
                else if code==404 { reply(nil,"Ticker not found. Check the symbol or import a CSV.") }
                else if attempt==1 && error==nil { self.fetch(s,2,reply,intraday) }
                else { reply(nil,"Couldn’t load "+s+". Check your connection, try later or import daily prices from CSV.") }
            }
        }.resume()
    }
}
let host=Host()
app.setActivationPolicy(.regular)
app.delegate=host
app.run()
