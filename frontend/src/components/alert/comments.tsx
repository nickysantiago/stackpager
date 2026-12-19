"use client";

import { Lock } from "lucide-react";
import { useId, useState } from "react";
import { COMMENT_MAX_LENGTH, addComment, deleteComment, useMyComments, type Comment } from "@/lib/comment-store";
import { account } from "@/lib/stacks";
import { Panel } from "../app/panel";
import { buttonClass } from "../button";

const timeFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });

function CommentItem({ comment }: { comment: Comment }) {
  const [confirming, setConfirming] = useState(false);
  return (
    <li className="flex gap-3">
      <span
        className="grid size-8 shrink-0 place-items-center rounded-full bg-line text-xs font-medium text-ink-2"
        aria-hidden="true"
      >
        {account.name.charAt(0)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
          <span className="font-medium">{account.name}</span>
          <time dateTime={comment.createdAt} className="text-[13px] text-ink-3">
            {timeFormat.format(new Date(comment.createdAt))}
          </time>
        </p>
        <p className="mt-1 text-sm leading-relaxed break-words whitespace-pre-wrap text-ink-2">{comment.text}</p>
        <div className="mt-1.5 flex gap-3 text-[13px]">
          {confirming ? (
            <>
              <button
                type="button"
                className="text-critical hover:underline"
                onClick={() => deleteComment(comment.id)}
              >
                Delete for good
              </button>
              <button type="button" className="text-ink-2 hover:text-ink" onClick={() => setConfirming(false)}>
                Keep
              </button>
            </>
          ) : (
            <button type="button" className="text-ink-3 hover:text-ink" onClick={() => setConfirming(true)}>
              Delete
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

export function Comments({ alertId }: { alertId: string }) {
  const id = useId();
  const comments = useMyComments(alertId);
  const [text, setText] = useState("");
  const left = COMMENT_MAX_LENGTH - text.length;

  return (
    <Panel className="p-5">
      <h2 className="text-sm font-medium">
        Comments{" "}
        {comments && comments.length > 0 && <span className="text-ink-3 tabular-nums">{comments.length}</span>}
      </h2>
      <p className="mt-1 flex items-center gap-1.5 text-[13px] text-ink-3">
        <Lock className="size-3.5 shrink-0" aria-hidden="true" />
        Only you can see your comments.
      </p>

      <div className="max-w-3xl">
        {comments && comments.length > 0 && (
          <ul className="mt-5 space-y-5">
            {comments.map((comment) => (
              <CommentItem key={comment.id} comment={comment} />
            ))}
          </ul>
        )}

        <form
          className="mt-5"
          onSubmit={(event) => {
            event.preventDefault();
            if (!text.trim()) return;
            addComment(alertId, text);
            setText("");
          }}
        >
          <label htmlFor={id} className="sr-only">
            Add a comment
          </label>
          <textarea
            id={id}
            rows={3}
            value={text}
            maxLength={COMMENT_MAX_LENGTH}
            placeholder="Add a comment, such as what you checked or what's left to do"
            onChange={(event) => setText(event.target.value)}
            className="block min-h-20 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2.5 text-sm leading-relaxed placeholder:text-ink-3 light:bg-surface"
          />
          <div className="mt-3 flex items-center justify-between gap-4">
            <p className="text-[13px] text-ink-3 tabular-nums" role="status">
              {left <= 200 && `${left} characters left`}
            </p>
            <button type="submit" className={buttonClass("primary", "sm")} disabled={!text.trim() || !comments}>
              Post comment
            </button>
          </div>
        </form>
      </div>
    </Panel>
  );
}
