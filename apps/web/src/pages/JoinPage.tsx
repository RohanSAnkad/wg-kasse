import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router';
import { api } from '../api';
import { House } from '../components/House';
import { useI18n } from '../i18n';

export function JoinPage() {
  const { code = '' } = useParams();
  const { t } = useI18n();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const invite = useQuery({
    queryKey: ['invite', code],
    queryFn: () => api.invite(code),
    retry: false,
  });
  const accept = useMutation({
    mutationFn: () => api.acceptInvite(code),
    onSuccess: ({ wgId }) => {
      queryClient.invalidateQueries({ queryKey: ['wgs'] });
      navigate(`/wg/${wgId}`);
    },
  });

  if (invite.isError)
    return (
      <main>
        <p className="error">{t('inviteInvalid')}</p>
      </main>
    );
  if (!invite.data) return null;
  return (
    <main className="join-page">
      <section className="join">
        <House residents={[]} street />
        <h1>{t('joinTitle', { wg: invite.data.wgName })}</h1>
        <button
          type="button"
          className="sun"
          disabled={accept.isPending}
          onClick={() => accept.mutate()}
        >
          {t('join')}
        </button>
      </section>
    </main>
  );
}
