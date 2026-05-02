import { useState, useCallback } from 'react';
import Sidebar from '../components/Sidebar';
import ChatPanel from '../components/ChatPanel';

export default function DashboardPage() {
  const [conversationId, setConversationId] = useState(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const handleNewChat = useCallback(() => {
    setConversationId(null);
  }, []);

  const handleConversationUpdate = useCallback(() => {
    setRefreshTrigger((p) => p + 1);
  }, []);

  return (
    <div className="dashboard">
      <Sidebar
        conversationId={conversationId}
        setConversationId={setConversationId}
        onNewChat={handleNewChat}
        refreshTrigger={refreshTrigger}
      />
      <ChatPanel
        conversationId={conversationId}
        setConversationId={setConversationId}
        onConversationUpdate={handleConversationUpdate}
      />
    </div>
  );
}
