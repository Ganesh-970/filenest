import React, { createContext, useCallback, useContext, useState } from 'react';

interface PendingFilesContextValue {
  pendingFiles: File[];
  setPendingFiles: (files: File[]) => void;
  consumePendingFiles: () => File[];
}

const PendingFilesContext = createContext<PendingFilesContextValue | null>(null);

export const PendingFilesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [pendingFiles, setPendingFilesState] = useState<File[]>([]);

  const setPendingFiles = useCallback((files: File[]) => {
    setPendingFilesState(files);
  }, []);

  const consumePendingFiles = useCallback(() => {
    let taken: File[] = [];
    setPendingFilesState((prev) => {
      taken = prev;
      return [];
    });
    return taken;
  }, []);

  return (
    <PendingFilesContext.Provider value={{ pendingFiles, setPendingFiles, consumePendingFiles }}>
      {children}
    </PendingFilesContext.Provider>
  );
};

export function usePendingFiles(): PendingFilesContextValue {
  const ctx = useContext(PendingFilesContext);
  if (!ctx) throw new Error('usePendingFiles must be used inside PendingFilesProvider');
  return ctx;
}
