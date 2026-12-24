import { useState } from 'react';

// "Delete playlist" in a custom playlist's header. The first click asks, in
// place; only the second one deletes, because there is no undo and cloud sync
// carries the deletion to the user's other computers.
// `onDelete` makes the call and handles its outcome.
export default function DeletePlaylist({ name, onDelete }) {
    const [asking, setAsking] = useState(false);
    const [busy, setBusy] = useState(false);

    const confirm = async () => {
        if (busy) return;
        setBusy(true);
        try {
            await onDelete();
        } finally {
            setBusy(false);
            setAsking(false);
        }
    };

    if (!asking) {
        return (
            <button type="button" className="btn-danger pressable" onClick={() => setAsking(true)}>
                Delete playlist
            </button>
        );
    }
    return (
        <span
            role="group"
            aria-label={`Delete ${name}?`}
            className="delete-confirm"
            onKeyDown={(e) => { if (e.key === 'Escape' && !busy) setAsking(false); }}
        >
            <span>Delete this playlist?</span>
            <button type="button" className="btn-danger is-solid pressable" onClick={confirm} disabled={busy}>
                {busy ? 'Deleting…' : 'Delete'}
            </button>
            {/* Last, so it takes the place of the button that was just clicked:
                a double click must not delete. */}
            <button type="button" className="btn-neutral pressable" autoFocus onClick={() => setAsking(false)} disabled={busy}>Cancel</button>
        </span>
    );
}
