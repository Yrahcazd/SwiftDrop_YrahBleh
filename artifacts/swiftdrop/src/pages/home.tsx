import { useState, useRef, DragEvent } from "react";
import { UploadCloud, File as FileIcon, X, Zap } from "lucide-react";
import { formatBytes } from "@/lib/formatBytes";
import { useFileUploader } from "@/hooks/use-file-uploader";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { useGetStats } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function Home() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [expiryHours, setExpiryHours] = useState<string>("24");
  const [maxDownloads, setMaxDownloads] = useState<string>("0");

  const { uploadFile, isUploading, progressInfo } = useFileUploader();
  const { data: stats } = useGetStats();

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      setSelectedFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setSelectedFile(e.target.files[0]);
    }
  };

  const handleUpload = () => {
    if (!selectedFile) return;
    
    uploadFile(selectedFile, {
      expiryHours: expiryHours === "0" ? null : parseInt(expiryHours, 10),
      maxDownloads: maxDownloads === "0" ? null : parseInt(maxDownloads, 10),
    });
  };

  return (
    <div className="container mx-auto px-4 py-12 flex-1 flex flex-col items-center justify-center">
      <div className="w-full max-w-2xl space-y-8">
        
        <div className="text-center space-y-4 mb-8">
          <h1 className="text-4xl md:text-6xl font-bold tracking-tight">
            Share at the speed of <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-blue-400">light</span>.
          </h1>
          <p className="text-lg text-muted-foreground max-w-lg mx-auto">
            Frictionless file transfer. No accounts, no limits. Drop a file and get a link instantly.
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-6 md:p-8 relative overflow-hidden group">
          {/* Animated glow behind the upload box */}
          <div className="absolute inset-0 bg-gradient-to-br from-primary/10 via-transparent to-primary/5 opacity-0 group-hover:opacity-100 transition-opacity duration-700 pointer-events-none" />

          {isUploading && progressInfo ? (
            <div className="py-12 flex flex-col items-center justify-center space-y-6">
              <div className="w-20 h-20 rounded-full bg-primary/20 flex items-center justify-center animate-pulse">
                <Zap className="w-10 h-10 text-primary" />
              </div>
              <div className="w-full space-y-2">
                <div className="flex justify-between text-sm font-medium">
                  <span className="text-muted-foreground">{formatBytes(progressInfo.uploaded)} / {formatBytes(progressInfo.total)}</span>
                  <span className="text-primary">{progressInfo.progress}%</span>
                </div>
                <Progress value={progressInfo.progress} className="h-3" />
                <div className="flex justify-center text-xs text-muted-foreground">
                  {formatBytes(progressInfo.speed)}/s
                </div>
              </div>
              <h3 className="font-semibold text-xl">Uploading your file...</h3>
            </div>
          ) : !selectedFile ? (
            <div 
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`
                border-2 border-dashed rounded-xl py-20 px-6 flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-300
                ${isDragging ? 'border-primary bg-primary/10 scale-[1.02]' : 'border-white/10 hover:border-primary/50 hover:bg-white/5'}
              `}
            >
              <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mb-6 text-muted-foreground group-hover:text-primary transition-colors">
                <UploadCloud className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-semibold mb-2">Click or drag file to this area</h3>
              <p className="text-muted-foreground text-sm max-w-sm">
                Support for a single upload. Large files will be uploaded in chunks.
              </p>
              <input 
                type="file" 
                ref={fileInputRef} 
                className="hidden" 
                onChange={handleFileSelect}
              />
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex items-center gap-4 p-4 rounded-xl border border-white/10 bg-white/5">
                <div className="w-12 h-12 rounded-lg bg-primary/20 text-primary flex items-center justify-center shrink-0">
                  <FileIcon className="w-6 h-6" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{selectedFile.name}</p>
                  <p className="text-sm text-muted-foreground">{formatBytes(selectedFile.size)}</p>
                </div>
                <Button variant="ghost" size="icon" onClick={() => setSelectedFile(null)} className="shrink-0 text-muted-foreground hover:text-destructive">
                  <X className="w-5 h-5" />
                </Button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Expiration</Label>
                  <Select value={expiryHours} onValueChange={setExpiryHours}>
                    <SelectTrigger className="bg-background/50">
                      <SelectValue placeholder="Select expiry" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">1 Hour</SelectItem>
                      <SelectItem value="24">24 Hours</SelectItem>
                      <SelectItem value="168">7 Days</SelectItem>
                      <SelectItem value="0">Never</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Max Downloads</Label>
                  <Select value={maxDownloads} onValueChange={setMaxDownloads}>
                    <SelectTrigger className="bg-background/50">
                      <SelectValue placeholder="Select limit" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">1 Download</SelectItem>
                      <SelectItem value="5">5 Downloads</SelectItem>
                      <SelectItem value="10">10 Downloads</SelectItem>
                      <SelectItem value="0">Unlimited</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <Button 
                onClick={handleUpload} 
                className="w-full h-12 text-lg font-semibold rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground shadow-[0_0_20px_rgba(59,130,246,0.5)] hover:shadow-[0_0_30px_rgba(59,130,246,0.7)] transition-all"
              >
                Upload & Get Link
              </Button>
            </div>
          )}
        </div>

        {stats && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-12 opacity-80">
            <Card className="bg-white/5 border-white/10">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">Total Files</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.totalFiles}</div>
              </CardContent>
            </Card>
            <Card className="bg-white/5 border-white/10">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">Active</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.activeFiles}</div>
              </CardContent>
            </Card>
            <Card className="bg-white/5 border-white/10">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">Downloads</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.totalDownloads}</div>
              </CardContent>
            </Card>
            <Card className="bg-white/5 border-white/10">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">Total Data</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{formatBytes(stats.totalSizeBytes)}</div>
              </CardContent>
            </Card>
          </div>
        )}

      </div>
    </div>
  );
}
