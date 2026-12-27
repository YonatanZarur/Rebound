import Cocoa
let folder=CommandLine.arguments[1]
func drawIcon(_ n:Int, _ filename:String) {
    let b=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:n,pixelsHigh:n,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current=NSGraphicsContext(bitmapImageRep:b)!
    let ctx=NSGraphicsContext.current!.cgContext
    let scale=CGFloat(n)/1024
    ctx.scaleBy(x:scale,y:scale)
    let frame=NSRect(x:100,y:100,width:824,height:824)
    let shape=NSBezierPath(roundedRect:frame,xRadius:195,yRadius:195)
    ctx.saveGState()
    ctx.setShadow(offset:CGSize(width:0,height:-14),blur:27,color:NSColor.black.withAlphaComponent(0.26).cgColor)
    NSColor.black.setFill()
    shape.fill()
    ctx.restoreGState()
    NSGradient(starting:NSColor(srgbRed:0.035,green:0.18,blue:0.17,alpha:1),ending:NSColor(srgbRed:0.105,green:0.41,blue:0.345,alpha:1))!.draw(in:shape,angle:75)
    NSColor.white.withAlphaComponent(0.18).setStroke()
    shape.lineWidth=5;shape.stroke()
    let path=NSBezierPath()
    path.move(to:NSPoint(x:243,y:592))
    path.line(to:NSPoint(x:430,y:340))
    path.line(to:NSPoint(x:770,y:684))
    path.move(to:NSPoint(x:545,y:684))
    path.line(to:NSPoint(x:770,y:684))
    path.line(to:NSPoint(x:770,y:459))
    path.lineWidth=83;path.lineJoinStyle = .round;path.lineCapStyle = .round
    NSColor(srgbRed:0.67,green:0.97,blue:0.775,alpha:1).setStroke()
    ctx.setShadow(offset:CGSize(width:0,height:-8),blur:14,color:NSColor.black.withAlphaComponent(0.15).cgColor)
    path.stroke()
    NSGraphicsContext.restoreGraphicsState()
    try! b.representation(using:.png,properties:[:])!.write(to:URL(fileURLWithPath:folder+"/"+filename+".png"))
}
for n in [16,32,128,256,512]{
    drawIcon(n,"icon_\(n)x\(n)")
    drawIcon(n*2,"icon_\(n)x\(n)@2x")
}
