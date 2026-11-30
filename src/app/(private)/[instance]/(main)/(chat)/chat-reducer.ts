export interface SendMessageDataState {
  mentions?: MentionableUser[];
  text: string;
  file?: File;
  fileId?: number;
  sendAsAudio: boolean;
  sendAsDocument: boolean;
  isEmojiMenuOpen: boolean;
  quotedId?: number | null;
  forwardMode?: boolean;
  selectedMessages?: number[];
}
interface MentionableUser {
  userId: number;
  name: string;
  phone: string;
}

type ChangeTextAction = { type: "change-text"; text: string };
type AddEmojiAction = { type: "add-emoji"; emoji: string };
type AttachFileAction = { type: "attach-file"; file: File };
type ReplaceFileAction = { type: "replace-file"; originalFile: File; file: File };
type AttachFileIdAction = { type: "attach-file-id"; fileId: number };
type SetAudioAction = { type: "set-audio"; file: File };
type RemoveFileAction = { type: "remove-file" };
type ToggleEmojiMenuAction = { type: "toggle-emoji-menu" };
type QuoteMessageAction = {
  type: "quote-message";
  id: number;
};
type RemoveQuotedMessageAction = {
  type: "remove-quoted-message";
};
type SetMentionsAction = {
  type: "set-mentions";
  mentions: MentionableUser[];
};
type ResetAction = { type: "reset" };
type ToggleForwardMode = { type: "toggle-forward-mode" };
type SelectMessage = { type: "select-message"; messageId: number };
type ClearForward = { type: "clear-forward" };
export type ChangeMessageDataAction =
  | ChangeTextAction
  | AddEmojiAction
  | AttachFileAction
  | ReplaceFileAction
  | AttachFileIdAction
  | SetAudioAction
  | RemoveFileAction
  | ToggleEmojiMenuAction
  | ResetAction
  | QuoteMessageAction
  | RemoveQuotedMessageAction
  | SetMentionsAction
  | ToggleForwardMode
  | SelectMessage
  | ClearForward;

export default function ChatReducer(
  state: SendMessageDataState,
  action: ChangeMessageDataAction,
): SendMessageDataState {
  let isDocument = false;
  let isAudio = false;

  switch (action.type) {
    case "change-text":
      return { ...state, text: action.text };
    case "add-emoji":
      return { ...state, text: state.text + action.emoji };
    case "attach-file":
      isDocument = !["video", "image"].some((value) => action.file.type.includes(value));

      return {
        ...state,
        sendAsAudio: isAudio,
        sendAsDocument: isDocument,
        text: state.text,
        file: action.file,
        fileId: undefined,
        isEmojiMenuOpen: false,
      };
    case "replace-file":
      return state.file === action.originalFile ? { ...state, file: action.file } : state;
    case "attach-file-id":
      return {
        ...state,
        sendAsAudio: isAudio,
        sendAsDocument: isDocument,
        text: state.text,
        file: undefined,
        fileId: action.fileId,
        isEmojiMenuOpen: false,
      };
    case "set-audio":
      isAudio = true;

      return {
        ...state,
        sendAsAudio: isAudio,
        sendAsDocument: isDocument,
        text: state.text,
        file: action.file,
        fileId: undefined,
        isEmojiMenuOpen: false,
      };
    case "remove-file":
      return {
        ...state,
        sendAsAudio: isAudio,
        sendAsDocument: isDocument,
        text: state.text,
        file: undefined,
        fileId: undefined,
        isEmojiMenuOpen: false,
      };
    case "toggle-emoji-menu":
      return {
        ...state,
        isEmojiMenuOpen: !state.isEmojiMenuOpen,
      };
    case "quote-message":
      return {
        ...state,
        quotedId: action.id,
      };
    case "set-mentions":
      return {
        ...state,
        mentions: action.mentions,
      };
    case "toggle-forward-mode":
      return {
        ...state,
        forwardMode: !state.forwardMode,
        selectedMessages: [],
      };

    case "select-message":
      return {
        ...state,
        selectedMessages: state.selectedMessages?.includes(action.messageId)
          ? state.selectedMessages.filter((id) => id !== action.messageId)
          : [...(state.selectedMessages || []), action.messageId],
      };

    case "clear-forward":
      return {
        ...state,
        forwardMode: false,
        selectedMessages: [],
      };
    case "remove-quoted-message":
      return { ...state, quotedId: undefined };
    default:
      return {
        ...state,
        text: "",
        file: undefined,
        fileId: undefined,
        mentions: [],
        quotedId: undefined,
        sendAsAudio: false,
        sendAsDocument: false,
        isEmojiMenuOpen: false,
      };
  }
}
