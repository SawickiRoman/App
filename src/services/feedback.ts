import { getFunctions, httpsCallable } from 'firebase/functions';
import app, { firestoreRegion } from './firebase';

const FEEDBACK_MAX_LENGTH = 500;

interface SubmitFeedbackRequest {
  message: string;
}

interface SubmitFeedbackResponse {
  ok: boolean;
}

const functions = getFunctions(app, firestoreRegion);
const submitFeedbackCallable = httpsCallable<SubmitFeedbackRequest, SubmitFeedbackResponse>(
  functions,
  'submitFeedback',
);

export async function submitFeedback(message: string): Promise<void> {
  const trimmedMessage = message.trim();

  if (!trimmedMessage) {
    throw new Error('Feedback message is required.');
  }

  await submitFeedbackCallable({
    message: trimmedMessage.slice(0, FEEDBACK_MAX_LENGTH),
  });
}
