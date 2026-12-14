#import <Foundation/Foundation.h>
#import <AVFoundation/AVFoundation.h>
#import <Metal/Metal.h>
#import <CoreText/CoreText.h>
#import <ImageIO/ImageIO.h>
#include <vector>
#include <string>
#include <cmath>

// 将中文轮廓精确居中，写入等宽纹理格。前两排宋体，后两排黑体。
static id<MTLTexture> typeAtlas(id<MTLDevice> dev, int n){
    int w=8*n,h=4*n;
    std::vector<unsigned char> data(w*h);
    CGColorSpaceRef cs=CGColorSpaceCreateDeviceGray();
    CGContextRef ctx=CGBitmapContextCreate(data.data(),w,h,8,w,cs,kCGImageAlphaNone);
    CGContextSetGrayFillColor(ctx,1,1);
    CGContextSetGrayStrokeColor(ctx,1,1);
    CGContextSetLineJoin(ctx,kCGLineJoinRound);
    NSString *words=@"一瞬万象云水动态设计山海生花无界";
    for(int j=0;j<2;j++) {
        auto font=CTFontCreateWithName(j?CFSTR("PingFangSC-Semibold"):CFSTR("STSongti-SC-Black"),0.88*n,nullptr);
        for(int i=0;i<16;i++){
            UniChar ch=[words characterAtIndex:i];
            CGGlyph glyph=0;
            CTFontGetGlyphsForCharacters(font,&ch,&glyph,1);
            auto path=CTFontCreatePathForGlyph(font,glyph,nullptr);
            auto box=CGPathGetBoundingBox(path);
            CGContextSaveGState(ctx);
            CGContextTranslateCTM(ctx,(i%8+.5)*n-CGRectGetMidX(box),h-(i/8+.5+j*2)*n-CGRectGetMidY(box));
            CGContextAddPath(ctx,path);
            CGContextSetLineWidth(ctx,(j?.026:.0025)*n);
            CGContextDrawPath(ctx,kCGPathFillStroke);
            CGContextRestoreGState(ctx);
            CGPathRelease(path);
        }
        CFRelease(font);
    }
    CGContextRelease(ctx);CGColorSpaceRelease(cs);
    auto desc=[MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatR8Unorm width:w height:h mipmapped:NO];
    auto tex=[dev newTextureWithDescriptor:desc];
    [tex replaceRegion:MTLRegionMake2D(0,0,w,h) mipmapLevel:0 withBytes:data.data() bytesPerRow:w];
    return tex;
}

// 所有坐标基于帧号，静帧与电影采用相同的快门和采样。
struct Params {int width,height,frame,samples;};
int main(int argc,char**argv){@autoreleasepool{
    if(argc<5) return 1;
    NSString* target=[NSString stringWithUTF8String:argv[1]];
    int width=atoi(argv[2]),height=width*9/16, samples=atoi(argv[3]);
    bool photo=[target hasSuffix:@"/"];
    if((!photo&&argc!=6)||width<=0||width%16||samples<=0)return 1;
    NSString *logPrefix=[NSString stringWithFormat:@"[renderFilm 万象渲染][片段=%@]",target];
    const char *log=logPrefix.UTF8String;
    if(!photo&&[[NSFileManager defaultManager] fileExistsAtPath:target]) return 2;
    if(photo)[[NSFileManager defaultManager] createDirectoryAtPath:target withIntermediateDirectories:YES attributes:nil error:nil];
    auto dev=MTLCreateSystemDefaultDevice();
    if(!dev){fprintf(stderr,"%s 无法使用显卡\n",log);return 1;}
    NSError *err=nil;
    // 按渲染依赖顺序拼接内核，编辑任一镜头后只需重新运行。
    NSMutableString* shader=[NSMutableString string];
    for(NSString* part in @[@"base",@"land",@"poster",@"lotus",@"stars",@"bloom",@"cover",@"main"]){
        auto path=[NSString stringWithFormat:@"atelier/%@.msl",part];
        auto src=[NSString stringWithContentsOfFile:path encoding:NSUTF8StringEncoding error:&err];
        if(!src){fprintf(stderr,"%s 无法读取 %s\n",log,path.UTF8String);return 1;}
        [shader appendFormat:@"%@\n",src];
    }
    auto lib=[dev newLibraryWithSource:shader options:nil error:&err];
    if(!lib){fprintf(stderr,"%s 编译失败 %s\n",log,err.description.UTF8String);return 1;}
    auto paint=[dev newComputePipelineStateWithFunction:[lib newFunctionWithName:@"expose"] error:&err];
    auto grade=[dev newComputePipelineStateWithFunction:[lib newFunctionWithName:@"finish"] error:&err];
    if(!paint||!grade){fprintf(stderr,"%s 管线创建失败 %s\n",log,err.description.UTF8String);return 1;}
    auto queue=[dev newCommandQueue];
    auto type=typeAtlas(dev,1024);
    auto desc=[MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA16Float width:width height:height mipmapped:YES];
    desc.usage=MTLTextureUsageShaderRead|MTLTextureUsageShaderWrite;
    desc.storageMode=MTLStorageModePrivate;
    auto hdr=[dev newTextureWithDescriptor:desc];
    desc=[MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatBGRA8Unorm width:width height:height mipmapped:NO];
    desc.usage=MTLTextureUsageShaderWrite;
    auto rendered=[dev newTextureWithDescriptor:desc];

    // 使用系统编码器直接写电影，避免在项目中堆积上千张无损帧。
    AVAssetWriter *writer=nil;
    AVAssetWriterInput *input=nil;
    AVAssetWriterInputPixelBufferAdaptor *adapter=nil;
    if(!photo){
        bool master=[target hasSuffix:@".mov"];
        writer=[AVAssetWriter assetWriterWithURL:[NSURL fileURLWithPath:target] fileType:master?AVFileTypeQuickTimeMovie:AVFileTypeMPEG4 error:&err];
        NSMutableDictionary *settings=[@{AVVideoCodecKey:master?AVVideoCodecTypeAppleProRes422HQ:AVVideoCodecTypeH264,AVVideoWidthKey:@(width),AVVideoHeightKey:@(height),
          AVVideoColorPropertiesKey:@{AVVideoColorPrimariesKey:AVVideoColorPrimaries_ITU_R_709_2,AVVideoTransferFunctionKey:AVVideoTransferFunction_ITU_R_709_2, AVVideoYCbCrMatrixKey:AVVideoYCbCrMatrix_ITU_R_709_2}} mutableCopy];
        if(!master) settings[AVVideoCompressionPropertiesKey]=@{AVVideoAverageBitRateKey:@(width*11000),AVVideoMaxKeyFrameIntervalKey:@30,AVVideoProfileLevelKey:AVVideoProfileLevelH264HighAutoLevel};
        input=[AVAssetWriterInput assetWriterInputWithMediaType:AVMediaTypeVideo outputSettings:settings];
        input.mediaTimeScale=600;
        adapter=[AVAssetWriterInputPixelBufferAdaptor assetWriterInputPixelBufferAdaptorWithAssetWriterInput:input sourcePixelBufferAttributes:@{(id)kCVPixelBufferPixelFormatTypeKey:@(kCVPixelFormatType_32BGRA),(id)kCVPixelBufferWidthKey:@(width),(id)kCVPixelBufferHeightKey:@(height)}];
        writer.shouldOptimizeForNetworkUse=YES;
        [writer addInput:input];
        if(![writer startWriting]){fprintf(stderr,"%s 写入失败 %s\n",log,writer.error.description.UTF8String);return 1;}
        [writer startSessionAtSourceTime:kCMTimeZero];
    }
    int first=atoi(argv[4]), count=photo?argc-4:atoi(argv[5])-first;
    auto start=CFAbsoluteTimeGetCurrent();
    for(int k=0;k<count;k++){@autoreleasepool{
        int f=photo?atoi(argv[k+4]):first+k;
        Params pm={width,height,f,samples};
        auto cmd=[queue commandBuffer];
        auto pass=^(id<MTLComputePipelineState> pipe,id<MTLTexture> a,id<MTLTexture> b){
            auto enc=[cmd computeCommandEncoder];[enc setComputePipelineState:pipe];
            [enc setTexture:a atIndex:0];[enc setTexture:b atIndex:1];[enc setBytes:&pm length:sizeof(pm) atIndex:0];
            [enc dispatchThreads:MTLSizeMake(width,height,1) threadsPerThreadgroup:MTLSizeMake(16,8,1)];[enc endEncoding];
        };
        pass(paint,type,hdr);
        auto blit=[cmd blitCommandEncoder];
        [blit generateMipmapsForTexture:hdr];[blit endEncoding];
        pass(grade,hdr,rendered);
        [cmd commit];[cmd waitUntilCompleted];
        if(cmd.error){fprintf(stderr,"%s 计算失败 %s\n",log,cmd.error.description.UTF8String);return 1;}
        if(photo){
            NSString *file=[target stringByAppendingFormat:@"%04d.jpg",f];
            if([[NSFileManager defaultManager] fileExistsAtPath:file])return 3;
            auto cs=CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
            auto ctx=CGBitmapContextCreate(nil,width,height,8,width*4,cs,kCGBitmapByteOrder32Little|kCGImageAlphaPremultipliedFirst);
            [rendered getBytes:CGBitmapContextGetData(ctx) bytesPerRow:width*4 fromRegion:MTLRegionMake2D(0,0,width,height) mipmapLevel:0];
            auto im=CGBitmapContextCreateImage(ctx);
            auto dst=CGImageDestinationCreateWithURL((__bridge CFURLRef)[NSURL fileURLWithPath:file],CFSTR("public.jpeg"),1,nil);
            CGImageDestinationAddImage(dst,im,(__bridge CFDictionaryRef)@{(id)kCGImageDestinationLossyCompressionQuality:@.96});
            CGImageDestinationFinalize(dst);
            CFRelease(dst);CGImageRelease(im);CGContextRelease(ctx);CGColorSpaceRelease(cs);
        }else{
            while(!input.readyForMoreMediaData && writer.status==AVAssetWriterStatusWriting) [NSThread sleepForTimeInterval:.002];
            CVPixelBufferRef px=nil;
            if(CVPixelBufferPoolCreatePixelBuffer(nil,adapter.pixelBufferPool,&px)!=kCVReturnSuccess)return 4;
            CVPixelBufferLockBaseAddress(px,0);
            [rendered getBytes:CVPixelBufferGetBaseAddress(px) bytesPerRow:CVPixelBufferGetBytesPerRow(px) fromRegion:MTLRegionMake2D(0,0,width,height) mipmapLevel:0];
            CVPixelBufferUnlockBaseAddress(px,0);
            if(![adapter appendPixelBuffer:px withPresentationTime:CMTimeMake(k,60)]){
                fprintf(stderr,"%s 编码失败 %s\n",log,writer.error.description.UTF8String);return 5;
            }
            CVPixelBufferRelease(px);
        }
        if(k%60==0||k==count-1)fprintf(stderr,"%s 已输出 %d/%d 帧，耗时 %.2f 秒\n",log,k+1,count,CFAbsoluteTimeGetCurrent()-start);
    }}
    if(!photo){
        [writer endSessionAtSourceTime:CMTimeMake(count,60)];
        [input markAsFinished];
        auto lock=dispatch_semaphore_create(0);
        [writer finishWritingWithCompletionHandler:^{dispatch_semaphore_signal(lock);}];
        dispatch_semaphore_wait(lock,DISPATCH_TIME_FOREVER);
        if(writer.status!=AVAssetWriterStatusCompleted){fprintf(stderr,"%s 写入失败 %s\n",log,writer.error.description.UTF8String);return 6;}
    }
    return 0;
}}
