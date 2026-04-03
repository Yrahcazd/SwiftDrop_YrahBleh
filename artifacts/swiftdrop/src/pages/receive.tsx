import { useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Search, DownloadCloud } from "lucide-react";

export function Receive() {
  const [code, setCode] = useState("");
  const [, setLocation] = useLocation();

  const handleReceive = (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim()) {
      setLocation(`/transfer/${code.trim()}`);
    }
  };

  return (
    <div className="container mx-auto px-4 py-20 flex-1 flex items-center justify-center">
      <div className="w-full max-w-md">
        
        <div className="text-center mb-10">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-primary/20 flex items-center justify-center mb-6">
            <DownloadCloud className="w-8 h-8 text-primary" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight mb-2">Receive File</h1>
          <p className="text-muted-foreground">
            Enter a transfer code or ID to download your file.
          </p>
        </div>

        <Card className="glass-panel border-white/10 bg-white/5">
          <CardHeader>
            <CardTitle>Transfer Code</CardTitle>
            <CardDescription>Paste the ID from the share link</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleReceive} className="space-y-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <Input 
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="e.g. clkg8y..." 
                  className="pl-10 h-14 bg-background/50 text-lg"
                  autoFocus
                />
              </div>
              <Button type="submit" disabled={!code.trim()} className="w-full h-12 text-lg font-semibold bg-primary hover:bg-primary/90">
                Find File
              </Button>
            </form>
          </CardContent>
        </Card>

      </div>
    </div>
  );
}
