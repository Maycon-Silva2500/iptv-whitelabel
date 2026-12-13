import React from 'react';
import { Sidebar, NavSectionId } from '../components/Sidebar';

interface TvShellProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  onOpenSearch?: () => void;
  connectionStatus?: 'connected' | 'disconnected';
  children: React.ReactNode;
}

export const TvShell: React.FC<TvShellProps> = ({
  activeSection,
  onSelectSection,
  onOpenSearch,
  connectionStatus = 'disconnected',
  children,
}) => {
  return (
    <div className="tv-shell">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={onSelectSection}
        onOpenSearch={onOpenSearch}
        connectionStatus={connectionStatus}
      />

      <main className="tv-main">{children}</main>
    </div>
  );
};
