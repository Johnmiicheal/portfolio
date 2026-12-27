// Turns a picture into a die-cut sticker: the subject lifted off its background (the way Photos does it), a thick white
// edge round it, and a fine grey line round that so it reads on white.
//
// usage: sticker <in> <out.png> <edge px> <lift|keep|card> [x,y,w,h crop, top-left origin] [radius for card]
import CoreImage
import Foundation
import Vision

let args = CommandLine.arguments
guard args.count >= 5, var image = CIImage(contentsOf: URL(fileURLWithPath: args[1])) else {
  fputs("usage: sticker <in> <out.png> <edge> <lift|keep|card> [x,y,w,h] [radius]\n", stderr); exit(1)
}
let output = URL(fileURLWithPath: args[2]), edge = Double(args[3])!, mode = args[4]
let context = CIContext(options: [.workingColorSpace: CGColorSpace(name: CGColorSpace.sRGB)!])

if args.count > 5 {
  let p = args[5].split(separator: ",").map { Double($0)! }, height = image.extent.height
  let rect = CGRect(x: p[0], y: height - p[1] - p[3], width: p[2], height: p[3])
  image = image.cropped(to: rect).transformed(by: CGAffineTransform(translationX: -rect.minX, y: -rect.minY))
}

switch mode {
case "lift":
  let picture = context.createCGImage(image, from: image.extent)!
  let request = VNGenerateForegroundInstanceMaskRequest(), handler = VNImageRequestHandler(cgImage: picture)
  try handler.perform([request])
  guard let found = request.results?.first else { fputs("no subject found\n", stderr); exit(2) }
  image = CIImage(cvPixelBuffer: try found.generateMaskedImage(ofInstances: found.allInstances, from: handler, croppedToInstancesExtent: true))
case "card":
  let radius = args.count > 6 ? Double(args[6])! : 12
  let mask = CIFilter(name: "CIRoundedRectangleGenerator", parameters: ["inputExtent": CIVector(cgRect: image.extent), "inputRadius": radius, "inputColor": CIColor.white])!.outputImage!
  image = image.applyingFilter("CIBlendWithAlphaMask", parameters: ["inputBackgroundImage": CIImage.empty(), "inputMaskImage": mask]).cropped(to: image.extent)
default: break
}

// Room round it for the edge, then the edge: the shape grown, in white, and grown a touch more, in grey, underneath.
let pad = (edge + 6).rounded(.up)
image = image.transformed(by: CGAffineTransform(translationX: pad - image.extent.minX, y: pad - image.extent.minY))
let sheet = CGRect(x: 0, y: 0, width: image.extent.width + 2 * pad, height: image.extent.height + 2 * pad)
func silhouette(_ color: CIColor, grownBy by: Double) -> CIImage {
  let shape = image.applyingFilter("CIColorMatrix", parameters: [
    "inputRVector": CIVector(x: 0, y: 0, z: 0, w: 0), "inputGVector": CIVector(x: 0, y: 0, z: 0, w: 0), "inputBVector": CIVector(x: 0, y: 0, z: 0, w: 0),
    "inputAVector": CIVector(x: 0, y: 0, z: 0, w: 1), "inputBiasVector": CIVector(x: color.red, y: color.green, z: color.blue, w: 0),
  ]).cropped(to: sheet)
  // Grown round, then softened a hair and hardened again, so the edge is smooth rather than stepped.
  let grown = shape.applyingFilter("CIMorphologyMaximum", parameters: ["inputRadius": by]).applyingFilter("CIGaussianBlur", parameters: ["inputRadius": 1.2]).cropped(to: sheet)
  return grown.applyingFilter("CIColorMatrix", parameters: ["inputAVector": CIVector(x: 0, y: 0, z: 0, w: 2.2), "inputBiasVector": CIVector(x: 0, y: 0, z: 0, w: -0.6)])
    .applyingFilter("CIColorClamp").cropped(to: sheet)
}
let line = silhouette(CIColor(red: 0.80, green: 0.80, blue: 0.78), grownBy: edge + 1.6), white = silhouette(.white, grownBy: edge)
let sticker = image.composited(over: white.composited(over: line)).cropped(to: sheet)
try context.writePNGRepresentation(of: sticker, to: output, format: .RGBA8, colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!)
print("\(output.lastPathComponent) \(Int(sheet.width))x\(Int(sheet.height))")
