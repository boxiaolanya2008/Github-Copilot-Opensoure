import { Button, ConfirmDialog } from '@/components/feedback';

export interface EditMessageDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (revertCode: boolean) => void;
  busy?: boolean;
}

export function EditMessageDialog({ open, onOpenChange, onConfirm, busy = false }: EditMessageDialogProps) {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (busy && !next) return;
        onOpenChange(next);
      }}
      title="Edit message"
      description="Changes to files made by the conversation after this message can be reverted."
      size="medium"
      footer={
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button
            variant="default"
            size="medium"
            data-testid="edit-message-cancel"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            variant="default"
            size="medium"
            data-testid="edit-message-save"
            disabled={busy}
            onClick={() => onConfirm(false)}
          >
            Edit without reverting
          </Button>
          <Button
            variant="primary"
            size="medium"
            data-testid="edit-message-revert"
            disabled={busy}
            onClick={() => onConfirm(true)}
          >
            Revert code changes &amp; edit
          </Button>
        </div>
      }
    >
      <p data-testid="edit-message-removes-after" className="mt-2 text-body-small text-muted">
        Saving removes this message and everything after it. Choose whether the file changes made by the conversation
        after this message are reverted along with it.
      </p>
    </ConfirmDialog>
  );
}

export default EditMessageDialog;
