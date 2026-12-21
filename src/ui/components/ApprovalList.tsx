import { useEffect, useState } from 'react';
import type { ApprovalRequest } from '../../shared/types';
import { inputFields, projectName } from '../format';

// How long the buttons stay off after a card appears or moves.
const ARM_MS = 600;

// `above` changes when the card moves, which could put its buttons under a click meant for another.
function Card({ request, above }: { request: ApprovalRequest; above: string }) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    setArmed(false);
    const timer = setTimeout(() => setArmed(true), ARM_MS);
    return () => clearTimeout(timer);
  }, [above]);

  return (
    <section className="request">
      <h2 title={request.cwd}>
        {projectName(request.cwd)} wants to use {request.toolName}
      </h2>
      <dl>
        {inputFields(request.input).map(([key, value]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="buttons">
        <button disabled={!armed} onClick={() => window.meerkat!.answer(request.id, 'deny')}>
          Deny
        </button>
        <button disabled={!armed} onClick={() => window.meerkat!.answer(request.id, 'allow')}>
          Allow
        </button>
      </div>
    </section>
  );
}

export function ApprovalList() {
  const [requests, setRequests] = useState<ApprovalRequest[]>([]);

  useEffect(() => {
    // Listen first, so a change during the first request is not missed.
    const stopListening = window.meerkat?.onRequests(setRequests);
    window.meerkat?.getRequests().then(setRequests);
    return stopListening;
  }, []);

  // Oldest first, so a new request never pushes the others down.
  return requests.map((request, i) => (
    <Card key={request.id} request={request} above={requests.slice(0, i).map((r) => r.id).join()} />
  ));
}
