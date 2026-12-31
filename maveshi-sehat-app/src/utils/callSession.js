// The conversation whose video call is open on this phone, or null
let activeConversationId = null;

export const setActiveCall = (conversationId) => {
  activeConversationId = conversationId == null ? null : String(conversationId);
};

export const getActiveCall = () => activeConversationId;
