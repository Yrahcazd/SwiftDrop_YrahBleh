import { useState, useCallback } from 'react';
import { useRequestUploadUrl, useCreateFile } from '@workspace/api-client-react';
import { useLocation } from 'wouter';
import { useToast } from '@/hooks/use-toast';

export interface UploadProgress {
  progress: number;
  speed: number; // bytes per second
  uploaded: number;
  total: number;
}

export function useFileUploader() {
  const [isUploading, setIsUploading] = useState(false);
  const [progressInfo, setProgressInfo] = useState<UploadProgress | null>(null);
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const requestUrl = useRequestUploadUrl();
  const createFile = useCreateFile();

  const uploadFile = useCallback(async (
    file: File,
    options: { maxDownloads: number | null; expiryHours: number | null }
  ) => {
    if (isUploading) return;
    setIsUploading(true);
    setProgressInfo({ progress: 0, speed: 0, uploaded: 0, total: file.size });

    try {
      // 1. Request presigned URL
      const { uploadURL, objectPath } = await requestUrl.mutateAsync({
        data: {
          name: file.name,
          size: file.size,
          contentType: file.type || 'application/octet-stream',
        }
      });

      // 2. Upload file bytes directly via XHR to get progress
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        let startTime = Date.now();
        let lastLoaded = 0;

        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const currentTime = Date.now();
            const timeDiff = (currentTime - startTime) / 1000; // in seconds
            
            if (timeDiff > 0.5) { // update speed every 0.5s
              const loadedDiff = event.loaded - lastLoaded;
              const speed = loadedDiff / timeDiff;
              
              setProgressInfo({
                progress: Math.round((event.loaded / event.total) * 100),
                speed,
                uploaded: event.loaded,
                total: event.total,
              });

              startTime = currentTime;
              lastLoaded = event.loaded;
            } else {
               setProgressInfo(prev => prev ? {
                ...prev,
                progress: Math.round((event.loaded / event.total) * 100),
                uploaded: event.loaded,
                total: event.total,
               } : null);
            }
          }
        };

        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve();
          } else {
            reject(new Error(`Upload failed with status ${xhr.status}`));
          }
        };

        xhr.onerror = () => reject(new Error('Upload failed due to network error'));

        xhr.open('PUT', uploadURL, true);
        xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
        xhr.send(file);
      });

      // 3. Create file record
      const fileRecord = await createFile.mutateAsync({
        data: {
          fileName: Math.random().toString(36).substring(2, 15), // Basic obfuscation, backend might handle this too
          originalName: file.name,
          fileSize: file.size,
          mimeType: file.type || 'application/octet-stream',
          objectPath,
          maxDownloads: options.maxDownloads,
          expiryHours: options.expiryHours,
        }
      });

      toast({
        title: 'Upload Complete',
        description: 'Your file is ready to share.',
      });

      // 4. Navigate to transfer page
      setLocation(`/transfer/${fileRecord.id}`);

    } catch (error: any) {
      console.error('Upload error:', error);
      toast({
        variant: 'destructive',
        title: 'Upload Failed',
        description: error.message || 'An unexpected error occurred during upload.',
      });
    } finally {
      setIsUploading(false);
      setProgressInfo(null);
    }
  }, [isUploading, requestUrl, createFile, setLocation, toast]);

  return {
    uploadFile,
    isUploading,
    progressInfo,
  };
}
