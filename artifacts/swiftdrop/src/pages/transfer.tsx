import { useParams } from "wouter";
import { useGetFile, useRecordDownload, getGetFileQueryKey } from "@workspace/api-client-react";
import { formatBytes } from "@/lib/formatBytes";
import { Button } from "@/components/ui/button";
import { QRCodeSVG } from "qrcode.react";
import { formatDistanceToNow } from "date-fns";
import { FileIcon, Download, Copy, CheckCircle, Clock, AlertTriangle } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { useQueryClient } from "@tanstack/react-query";

export function Transfer() {
  const params = useParams();
  const id = params.id as string;
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: file, isLoading, isError } = useGetFile(id, {
    query: {
      enabled: !!id,
      queryKey: getGetFileQueryKey(id),
    }
  });

  const recordDownload = useRecordDownload();
  const [copied, setCopied] = useState(false);
  
  const currentUrl = typeof window !== 'undefined' ? window.location.href : '';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopied(true);
      toast({ title: "Link copied to clipboard" });
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      toast({ title: "Failed to copy link", variant: "destructive" });
    }
  };

  const handleDownload = async () => {
    if (!file || file.isExpired) return;

    try {
      const response = await recordDownload.mutateAsync({ id });
      
      // Update cache optimistically if we have remaining downloads
      if (response.remainingDownloads !== undefined && response.remainingDownloads !== null) {
         queryClient.setQueryData(getGetFileQueryKey(id), (old: any) => 
           old ? { ...old, downloadCount: old.downloadCount + 1, isExpired: response.remainingDownloads === 0 } : old
         );
      } else {
        queryClient.invalidateQueries({ queryKey: getGetFileQueryKey(id) });
      }

      // Prepend our server base path to the objectPath
      const downloadUrl = `/api/storage${file.objectPath}`;

      // Trigger download
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = file.originalName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      toast({ title: "Download started" });
    } catch (error: any) {
      toast({ 
        title: "Download failed", 
        description: error.message || "Could not download file",
        variant: "destructive"
      });
    }
  };

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-20 flex justify-center">
        <Skeleton className="w-full max-w-3xl h-[400px] rounded-2xl bg-white/5" />
      </div>
    );
  }

  if (isError || !file) {
    return (
      <div className="container mx-auto px-4 py-20 flex flex-col items-center justify-center text-center">
        <AlertTriangle className="w-16 h-16 text-destructive mb-6" />
        <h1 className="text-3xl font-bold mb-4">File not found</h1>
        <p className="text-muted-foreground max-w-md">
          The file you're looking for doesn't exist, has expired, or the download limit has been reached.
        </p>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-12 md:py-20 flex justify-center">
      <div className="glass-panel rounded-2xl w-full max-w-3xl overflow-hidden flex flex-col md:flex-row">
        
        {/* Left side: File Details */}
        <div className="flex-1 p-8 md:p-10 flex flex-col border-b md:border-b-0 md:border-r border-white/10 bg-white/5">
          <div className="mb-8">
            <div className="w-16 h-16 rounded-xl bg-primary/20 flex items-center justify-center mb-6 text-primary">
              <FileIcon className="w-8 h-8" />
            </div>
            <h2 className="text-2xl font-bold break-all mb-2 leading-tight">{file.originalName}</h2>
            <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
              <span className="bg-background/50 px-2 py-1 rounded font-mono">{formatBytes(file.fileSize)}</span>
              <span className="uppercase tracking-wider">{file.mimeType.split('/')[1] || 'FILE'}</span>
            </div>
          </div>

          <div className="mt-auto space-y-4">
            {file.isExpired ? (
              <div className="bg-destructive/10 text-destructive border border-destructive/20 rounded-xl p-4 flex items-center gap-3">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <p className="font-medium">This file is no longer available.</p>
              </div>
            ) : (
              <>
                <Button 
                  onClick={handleDownload}
                  className="w-full h-14 text-lg font-semibold rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground shadow-[0_0_20px_rgba(59,130,246,0.3)] hover:shadow-[0_0_30px_rgba(59,130,246,0.5)] transition-all"
                >
                  <Download className="w-5 h-5 mr-2" />
                  Download File
                </Button>
                
                <div className="grid grid-cols-2 gap-4 text-sm">
                  {file.expiresAt && (
                    <div className="bg-background/40 p-3 rounded-lg flex items-center gap-2">
                      <Clock className="w-4 h-4 text-muted-foreground" />
                      <span className="text-muted-foreground">Expires in {formatDistanceToNow(new Date(file.expiresAt))}</span>
                    </div>
                  )}
                  {file.maxDownloads !== null && (
                    <div className="bg-background/40 p-3 rounded-lg flex items-center gap-2">
                      <Download className="w-4 h-4 text-muted-foreground" />
                      <span className="text-muted-foreground">{file.maxDownloads - file.downloadCount} downloads left</span>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Right side: QR & Share */}
        <div className="w-full md:w-80 p-8 flex flex-col items-center justify-center bg-black/20">
          <div className="bg-white p-4 rounded-xl mb-6 shadow-lg">
            <QRCodeSVG 
              value={currentUrl} 
              size={180} 
              level="H" 
              includeMargin={false}
              className="rounded-md"
            />
          </div>
          
          <p className="text-sm font-medium text-center mb-6 text-white/80">
            Scan to download on your mobile device
          </p>

          <div className="w-full relative group">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Copy className="w-4 h-4 text-muted-foreground" />
            </div>
            <input 
              type="text" 
              readOnly 
              value={currentUrl} 
              className="w-full bg-background/50 border border-white/10 rounded-lg py-3 pl-10 pr-24 text-sm font-mono text-muted-foreground truncate cursor-default focus:outline-none focus:border-primary/50 transition-colors"
            />
            <div className="absolute inset-y-1 right-1 flex items-center">
              <Button 
                size="sm" 
                variant={copied ? "default" : "secondary"} 
                className="h-full px-4 rounded-md"
                onClick={handleCopy}
              >
                {copied ? <CheckCircle className="w-4 h-4" /> : "Copy"}
              </Button>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
