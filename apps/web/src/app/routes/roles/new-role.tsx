import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { BackLink } from '@/components/ui/back-link';
import { paths } from '@/config/paths';
import { useCreateRole } from '@/features/roles/api/create-role';
import { RoleEditor } from '@/features/roles/components/role-editor';
import { toRequest } from '@/features/roles/utils/forms';
import { useCurrentUser } from '@/lib/auth';

export default function NewRolePage() {
  const { t } = useTranslation('roles');
  const navigate = useNavigate();
  const { data: user } = useCurrentUser();
  const create = useCreateRole();

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <BackLink to={paths.roles.list.getHref()}>{t('back')}</BackLink>
      <h1 className="text-2xl font-semibold">{t('form.newTitle')}</h1>
      <RoleEditor
        mine={user?.permissions}
        pending={create.isPending}
        error={create.error}
        onSubmit={(values) =>
          create.mutate(toRequest(values), {
            onSuccess: (role) => navigate(paths.roles.detail.getHref(role.id)),
          })
        }
        onCancel={() => navigate(paths.roles.list.getHref())}
      />
    </div>
  );
}
