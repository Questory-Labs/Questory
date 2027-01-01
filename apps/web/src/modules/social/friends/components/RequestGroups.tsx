"use client";

import { Button } from "@questorylabs/ui";
import type { FriendRequest, FriendSuggestion } from "@questorylabs/shared";
import { commonText, relativeDay } from "@/lib/social";
import type { FriendRowAction } from "../social.friends.types";
import { PersonGroup, PersonRow } from "./PersonRow";

type RowProps = {
  act: (action: FriendRowAction) => void;
  acting: FriendRowAction | null;
};

const REQUEST_NOTE: Record<FriendRequest["source"], string> = {
  code: "Used your friend code",
  steam: "Knows you from Steam",
};

export const RequestGroup = ({
  requests,
  act,
  acting,
}: RowProps & { requests: FriendRequest[] }) => (
  <PersonGroup title="Wants to be friends" hint={requests.length}>
    {requests.map((request) => (
      <PersonRow
        key={request.id}
        name={request.user.name}
        avatarUrl={request.user.avatarUrl}
        note={`${REQUEST_NOTE[request.source]} ${relativeDay(request.createdAt)}`}
      >
        <Button
          className="min-h-11"
          aria-label={`Accept ${request.user.name}`}
          disabled={acting !== null}
          onClick={() => act({ kind: "accept", id: request.id })}
        >
          Accept
        </Button>
        <Button
          className="min-h-11"
          variant="ghost"
          aria-label={`Decline ${request.user.name}`}
          disabled={acting !== null}
          onClick={() => act({ kind: "decline", id: request.id })}
        >
          Decline
        </Button>
      </PersonRow>
    ))}
  </PersonGroup>
);

export const SuggestionGroup = ({
  suggestions,
  act,
  acting,
}: RowProps & { suggestions: FriendSuggestion[] }) => (
  <PersonGroup title="Steam friends already here" hint="Add them to see their profile">
    {suggestions.map((person) => (
      <PersonRow
        key={person.steamId}
        name={person.name}
        avatarUrl={person.avatarUrl}
        common={
          person.commonGames > 0
            ? commonText({ domain: "games", count: person.commonGames })
            : null
        }
      >
        <Button
          className="min-h-11"
          variant="secondary"
          aria-label={`Add ${person.name}`}
          disabled={acting !== null}
          onClick={() => act({ kind: "add", steamId: person.steamId })}
        >
          Add
        </Button>
      </PersonRow>
    ))}
  </PersonGroup>
);

export const SentGroup = ({
  requests,
  act,
  acting,
}: RowProps & { requests: FriendRequest[] }) => (
  <PersonGroup title="Waiting for their answer" hint={requests.length}>
    {requests.map((request) => (
      <PersonRow
        key={request.id}
        name={request.user.name}
        avatarUrl={request.user.avatarUrl}
        note={`Asked ${relativeDay(request.createdAt)}`}
      >
        <Button
          className="min-h-11"
          variant="ghost"
          aria-label={`Cancel request to ${request.user.name}`}
          disabled={acting !== null}
          onClick={() => act({ kind: "cancel", id: request.id })}
        >
          Cancel request
        </Button>
      </PersonRow>
    ))}
  </PersonGroup>
);
