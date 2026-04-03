import { useState, useRef, useEffect, DragEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { formatBytes } from "@/lib/formatBytes";
import { Network, Copy, CheckCircle, UploadCloud, FileIcon, Zap, DownloadCloud } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Progress } from "@/components/ui/progress";

type ConnectionState = 'disconnected' | 'creating-offer' | 'waiting-for-answer' | 'joining' | 'connected';

export function P2P() {
  const { toast } = useToast();
  
  const [connectionState, setConnectionState] = useState<ConnectionState>('disconnected');
  const [offerStr, setOfferStr] = useState("");
  const [answerStr, setAnswerStr] = useState("");
  
  const [remoteOfferStr, setRemoteOfferStr] = useState("");
  const [remoteAnswerStr, setRemoteAnswerStr] = useState("");
  
  const [copiedOffer, setCopiedOffer] = useState(false);
  const [copiedAnswer, setCopiedAnswer] = useState(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  
  const [transferProgress, setTransferProgress] = useState(0);
  const [isTransferring, setIsTransferring] = useState(false);
  const [receivedFileMeta, setReceivedFileMeta] = useState<{ name: string; size: number; type: string } | null>(null);
  
  const peerConnection = useRef<RTCPeerConnection | null>(null);
  const dataChannel = useRef<RTCDataChannel | null>(null);
  
  const receiveBuffer = useRef<ArrayBuffer[]>([]);
  const receivedSize = useRef(0);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Initialize PeerConnection
  const initPeerConnection = () => {
    if (peerConnection.current) {
      peerConnection.current.close();
    }
    
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
      ]
    });
    
    pc.onicecandidate = (event) => {
      if (event.candidate === null) {
        // Gathering completed
        const desc = pc.localDescription;
        if (desc) {
          const encoded = btoa(JSON.stringify(desc));
          if (desc.type === 'offer') {
            setOfferStr(encoded);
            setConnectionState('waiting-for-answer');
          } else if (desc.type === 'answer') {
            setAnswerStr(encoded);
          }
        }
      }
    };
    
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        setConnectionState('connected');
        toast({ title: "Connected to peer!" });
      } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
        setConnectionState('disconnected');
        toast({ title: "Peer disconnected", variant: "destructive" });
        resetState();
      }
    };
    
    pc.ondatachannel = (event) => {
      const channel = event.channel;
      setupDataChannel(channel);
    };
    
    peerConnection.current = pc;
    return pc;
  };
  
  const setupDataChannel = (channel: RTCDataChannel) => {
    channel.binaryType = 'arraybuffer';
    
    channel.onopen = () => {
      console.log('Data channel open');
    };
    
    channel.onclose = () => {
      console.log('Data channel closed');
    };
    
    channel.onmessage = (event) => {
      if (typeof event.data === 'string') {
        // Metadata message
        try {
          const meta = JSON.parse(event.data);
          if (meta.type === 'file-meta') {
            setReceivedFileMeta({ name: meta.name, size: meta.size, type: meta.mimeType });
            receiveBuffer.current = [];
            receivedSize.current = 0;
            setIsTransferring(true);
            setTransferProgress(0);
          } else if (meta.type === 'file-done') {
            // File transfer complete
            const blob = new Blob(receiveBuffer.current, { type: receivedFileMeta?.type || 'application/octet-stream' });
            downloadBlob(blob, meta.name);
            setIsTransferring(false);
            setTransferProgress(100);
            toast({ title: "File received successfully" });
          }
        } catch (e) {
          console.error("Failed to parse metadata", e);
        }
      } else {
        // Binary chunk
        receiveBuffer.current.push(event.data);
        receivedSize.current += event.data.byteLength;
        
        if (receivedFileMeta) {
          setTransferProgress(Math.round((receivedSize.current / receivedFileMeta.size) * 100));
        }
      }
    };
    
    dataChannel.current = channel;
  };
  
  const downloadBlob = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const createOffer = async () => {
    setConnectionState('creating-offer');
    const pc = initPeerConnection();
    
    const dc = pc.createDataChannel('file-transfer');
    setupDataChannel(dc);
    
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
  };

  const acceptAnswer = async () => {
    if (!peerConnection.current || !remoteAnswerStr) return;
    
    try {
      const answerDesc = JSON.parse(atob(remoteAnswerStr));
      await peerConnection.current.setRemoteDescription(new RTCSessionDescription(answerDesc));
    } catch (e) {
      toast({ title: "Invalid Answer Code", variant: "destructive" });
    }
  };

  const joinWithOffer = async () => {
    if (!remoteOfferStr) return;
    
    setConnectionState('joining');
    try {
      const pc = initPeerConnection();
      const offerDesc = JSON.parse(atob(remoteOfferStr));
      await pc.setRemoteDescription(new RTCSessionDescription(offerDesc));
      
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
    } catch (e) {
      setConnectionState('disconnected');
      toast({ title: "Invalid Offer Code", variant: "destructive" });
    }
  };

  const sendFile = () => {
    if (!selectedFile || !dataChannel.current || dataChannel.current.readyState !== 'open') return;
    
    setIsTransferring(true);
    setTransferProgress(0);
    
    // Send metadata
    dataChannel.current.send(JSON.stringify({
      type: 'file-meta',
      name: selectedFile.name,
      size: selectedFile.size,
      mimeType: selectedFile.type
    }));
    
    // Read and send file in chunks
    const chunkSize = 64 * 1024; // 64KB chunks
    const reader = new FileReader();
    let offset = 0;
    
    reader.onload = (e) => {
      if (!e.target?.result || !dataChannel.current) return;
      
      dataChannel.current.send(e.target.result as ArrayBuffer);
      offset += (e.target.result as ArrayBuffer).byteLength;
      
      setTransferProgress(Math.round((offset / selectedFile.size) * 100));
      
      if (offset < selectedFile.size) {
        readNextChunk();
      } else {
        // Send done signal
        dataChannel.current.send(JSON.stringify({
          type: 'file-done',
          name: selectedFile.name
        }));
        setIsTransferring(false);
        setTransferProgress(100);
        toast({ title: "File sent successfully" });
        setSelectedFile(null); // Reset
      }
    };
    
    const readNextChunk = () => {
      const slice = selectedFile.slice(offset, offset + chunkSize);
      reader.readAsArrayBuffer(slice);
    };
    
    readNextChunk();
  };

  const resetState = () => {
    if (peerConnection.current) {
      peerConnection.current.close();
      peerConnection.current = null;
    }
    if (dataChannel.current) {
      dataChannel.current.close();
      dataChannel.current = null;
    }
    setConnectionState('disconnected');
    setOfferStr("");
    setAnswerStr("");
    setRemoteOfferStr("");
    setRemoteAnswerStr("");
    setSelectedFile(null);
    setIsTransferring(false);
    setTransferProgress(0);
  };
  
  useEffect(() => {
    return () => {
      if (peerConnection.current) peerConnection.current.close();
    };
  }, []);

  const copyToClipboard = async (text: string, setCopied: (v: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {}
  };

  // Drag and drop handlers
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

  return (
    <div className="container mx-auto px-4 py-12 flex-1 flex flex-col items-center justify-center">
      <div className="w-full max-w-2xl">
        
        <div className="text-center mb-10">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-primary/20 flex items-center justify-center mb-6">
            <Network className="w-8 h-8 text-primary" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight mb-2">AirDrop for Web</h1>
          <p className="text-muted-foreground">
            Peer-to-peer secure local transfer. Data never touches our servers.
          </p>
        </div>

        {connectionState === 'connected' ? (
          <Card className="glass-panel border-white/10 bg-white/5 overflow-hidden">
            <CardHeader className="bg-primary/5 border-b border-white/5 pb-4">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-xl flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
                    Connected to Peer
                  </CardTitle>
                  <CardDescription>Ready to send or receive files</CardDescription>
                </div>
                <Button variant="ghost" size="sm" onClick={resetState} className="text-muted-foreground hover:text-destructive">
                  Disconnect
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-6">
              
              {isTransferring ? (
                 <div className="py-12 flex flex-col items-center justify-center space-y-6">
                 <div className="w-20 h-20 rounded-full bg-primary/20 flex items-center justify-center animate-pulse">
                   <Zap className="w-10 h-10 text-primary" />
                 </div>
                 <div className="w-full space-y-2 text-center">
                   <div className="flex justify-between text-sm font-medium">
                     <span className="text-muted-foreground">Transferring...</span>
                     <span className="text-primary">{transferProgress}%</span>
                   </div>
                   <Progress value={transferProgress} className="h-3" />
                 </div>
               </div>
              ) : (
                <div className="space-y-6">
                  {!selectedFile ? (
                    <div 
                      onDragOver={handleDragOver}
                      onDragLeave={handleDragLeave}
                      onDrop={handleDrop}
                      onClick={() => fileInputRef.current?.click()}
                      className={`
                        border-2 border-dashed rounded-xl py-16 px-6 flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-300
                        ${isDragging ? 'border-primary bg-primary/10 scale-[1.02]' : 'border-white/10 hover:border-primary/50 hover:bg-white/5'}
                      `}
                    >
                      <div className="w-12 h-12 rounded-full bg-white/5 flex items-center justify-center mb-4 text-muted-foreground">
                        <UploadCloud className="w-6 h-6" />
                      </div>
                      <h3 className="text-lg font-semibold mb-1">Select a file to send</h3>
                      <p className="text-muted-foreground text-sm">Direct peer-to-peer transfer</p>
                      <input 
                        type="file" 
                        ref={fileInputRef} 
                        className="hidden" 
                        onChange={handleFileSelect}
                      />
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="flex items-center gap-4 p-4 rounded-xl border border-white/10 bg-white/5">
                        <div className="w-12 h-12 rounded-lg bg-primary/20 text-primary flex items-center justify-center shrink-0">
                          <FileIcon className="w-6 h-6" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium truncate">{selectedFile.name}</p>
                          <p className="text-sm text-muted-foreground">{formatBytes(selectedFile.size)}</p>
                        </div>
                        <Button variant="ghost" size="sm" onClick={() => setSelectedFile(null)}>Change</Button>
                      </div>
                      
                      <Button 
                        onClick={sendFile} 
                        className="w-full h-12 text-lg font-semibold bg-primary hover:bg-primary/90"
                      >
                        Send File Now
                      </Button>
                    </div>
                  )}
                  
                  <div className="text-center pt-4 border-t border-white/5">
                    <p className="text-sm text-muted-foreground flex items-center justify-center gap-2">
                      <DownloadCloud className="w-4 h-4" /> Waiting to receive files...
                    </p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        ) : (
          <Tabs defaultValue="host" className="w-full">
            <TabsList className="grid w-full grid-cols-2 mb-8 bg-background/50 h-12 p-1 border border-white/5">
              <TabsTrigger value="host" className="rounded-md data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                Host Transfer
              </TabsTrigger>
              <TabsTrigger value="join" className="rounded-md data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                Join Transfer
              </TabsTrigger>
            </TabsList>
            
            <TabsContent value="host" className="space-y-4">
              <Card className="glass-panel border-white/10 bg-white/5">
                <CardHeader>
                  <CardTitle>Host a connection</CardTitle>
                  <CardDescription>Generate a code and share it with your peer.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  
                  {connectionState === 'disconnected' && (
                    <Button onClick={createOffer} className="w-full h-12 bg-primary hover:bg-primary/90">
                      1. Generate Host Code
                    </Button>
                  )}
                  
                  {(connectionState === 'creating-offer' || connectionState === 'waiting-for-answer') && (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <label className="text-sm font-medium">2. Share this code with peer</label>
                        <div className="flex gap-2">
                          <Input value={offerStr} readOnly className="font-mono bg-background/50" />
                          <Button variant="secondary" onClick={() => copyToClipboard(offerStr, setCopiedOffer)}>
                            {copiedOffer ? <CheckCircle className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                          </Button>
                        </div>
                      </div>
                      
                      <div className="space-y-2">
                        <label className="text-sm font-medium">3. Enter peer's response code</label>
                        <div className="flex gap-2">
                          <Input 
                            placeholder="Paste response code here..." 
                            value={remoteAnswerStr}
                            onChange={(e) => setRemoteAnswerStr(e.target.value)}
                            className="font-mono bg-background/50"
                          />
                          <Button onClick={acceptAnswer} disabled={!remoteAnswerStr} className="shrink-0 bg-primary">
                            Connect
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}
                  
                </CardContent>
              </Card>
            </TabsContent>
            
            <TabsContent value="join" className="space-y-4">
              <Card className="glass-panel border-white/10 bg-white/5">
                <CardHeader>
                  <CardTitle>Join a connection</CardTitle>
                  <CardDescription>Enter the host's code to connect.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  
                  {connectionState === 'disconnected' && (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <label className="text-sm font-medium">1. Enter host code</label>
                        <Textarea 
                          placeholder="Paste the long host code here..." 
                          value={remoteOfferStr}
                          onChange={(e) => setRemoteOfferStr(e.target.value)}
                          className="font-mono bg-background/50 resize-none h-24"
                        />
                      </div>
                      <Button onClick={joinWithOffer} disabled={!remoteOfferStr} className="w-full h-12 bg-primary hover:bg-primary/90">
                        2. Generate Response Code
                      </Button>
                    </div>
                  )}
                  
                  {connectionState === 'joining' && answerStr && (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <label className="text-sm font-medium">3. Share this response code with host</label>
                        <div className="flex gap-2">
                          <Input value={answerStr} readOnly className="font-mono bg-background/50" />
                          <Button variant="secondary" onClick={() => copyToClipboard(answerStr, setCopiedAnswer)}>
                            {copiedAnswer ? <CheckCircle className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                          </Button>
                        </div>
                        <p className="text-xs text-muted-foreground mt-2">Waiting for host to accept the connection...</p>
                      </div>
                    </div>
                  )}
                  
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        )}

      </div>
    </div>
  );
}
