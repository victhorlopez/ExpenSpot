import { Button, Modal, Text } from '@kit';
import { useI18n } from '../i18n/I18nContext';

export const ConfirmModal = ({ title, text, action, onConfirm, onCancel }: { title: string; text: string; action: string; onConfirm: () => void; onCancel: () => void }) => {
  const { t } = useI18n();
  return (
    <Modal title={title} onEscape={onCancel}>
      <Text>{text}</Text>
      <div className="row end">
        <Button variant="text" autoFocus onClick={onCancel}>{t.common.cancel}</Button>
        <Button onClick={onConfirm}>{action}</Button>
      </div>
    </Modal>
  );
};
