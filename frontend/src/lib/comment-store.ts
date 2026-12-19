"use client";

import { createLocalStore } from "./local-store";
import { account } from "./stacks";

// Comments are private to the person who wrote them. Filtering by author here
// only decides what the page shows, and everything stays in this browser. Once
// comments are stored on a server, the API has to check the author itself.

export type Comment = {
  id: string;
  alertId: string;
  authorId: string;
  text: string;
  /** ISO timestamp. */
  createdAt: string;
};

export const COMMENT_MAX_LENGTH = 2000;

const { load, save, useItems } = createLocalStore<Comment>("stackpager.comments.v1", [], (comment) => comment);

/** The signed-in user's comments on an alert, oldest first. Null until storage is readable. */
export function useMyComments(alertId: string): Comment[] | null {
  const comments = useItems();
  return comments?.filter((comment) => comment.alertId === alertId && comment.authorId === account.id) ?? null;
}

export function addComment(alertId: string, text: string) {
  const comment: Comment = {
    // Not crypto.randomUUID(), which is missing when the app is opened over plain http.
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
    alertId,
    authorId: account.id,
    text: text.trim().slice(0, COMMENT_MAX_LENGTH),
    createdAt: new Date().toISOString(),
  };
  save([...load(), comment]);
}

export function deleteComment(id: string) {
  save(load().filter((comment) => comment.id !== id || comment.authorId !== account.id));
}
