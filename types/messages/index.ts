export interface Message {
  id: string;
  content: string;
  failed?: boolean;
  sending?: boolean;
  htmlContent?: string;
  sender: "me" | "system" | string;
  timestamp: string;
  type?: "silenced";
  mentions?: MessageMention[];
  reactions?: Reaction[];
}

export interface MessageMention {
  id: string;
  name: string;
  start: number;
  end: number;
}

export interface Conversation {
  id: string;
  name?: string;
  recipients: Recipient[];
  messages: Message[];
  lastMessageTime: string;
  unreadCount: number;
  pinned?: boolean;
  isTyping?: boolean;
  hideAlerts?: boolean;
}

export interface Recipient {
  id: string;
  name: string;
  avatar?: string;
  bio?: string;
  title?: string;
}

export type ReactionType = 'heart' | 'like' | 'dislike' | 'laugh' | 'emphasize' | 'question';

export const REACTION_TEXT: Record<ReactionType, string> = {
  heart: "loved",
  like: "liked",
  dislike: "disliked",
  laugh: "laughed at",
  emphasize: "emphasized",
  question: "questioned",
};

export interface Reaction {
  type: ReactionType;
  sender: string;
  timestamp: string;
}
