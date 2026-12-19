import { useEffect, useState } from 'react';
import { canPromptInstall, promptInstall, subscribeInstallAvailability } from '../lib/installApp';
import { ExternalLink, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../components/ui/primitives';
import { PUBLIC_SITE_URL } from '../lib/supabase';

export default function Settings() {
  const [available, setAvailable] = useState(canPromptInstall);
  const [message, setMessage] = useState('');
  const [installed, setInstalled] = useState(() => window.matchMedia('(display-mode: standalone)').matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
  useEffect(() => {
    const update = () => {
      setAvailable(canPromptInstall());
      setInstalled(window.matchMedia('(display-mode: standalone)').matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
    };
    return subscribeInstallAvailability(update);
  }, []);
  const install = async () => {
    try {
      const result = await promptInstall();
      setMessage(result === 'accepted' ? 'Installation accepted. Follow your device’s instructions to finish.' : result === 'dismissed' ? 'Installation cancelled. You can try again when your browser offers it.' : 'Use your browser’s install or Add to Home Screen menu.');
    } catch { setMessage('Unable to start installation. Use your browser’s install or Add to Home Screen menu.'); }
  };
  return <><PageHeader title="Settings" subtitle="Your RAFNA administration workspace." />
    <div className="grid gap-4 md:grid-cols-2">
      <section className="card p-6"><h2 className="section-title">Install RafnaStore</h2>
        {installed ? <p className="mt-2 text-sm text-slate-500">RafnaStore is open as an installed app.</p> : <><p className="mt-2 text-sm text-slate-500">Add the admin app to your home screen for quick access. An internet connection and an authorised session are still required.</p>
          {available && <button className="btn-primary mt-4" type="button" onClick={() => void install()}>Install RafnaStore</button>}
          <p className="mt-3 text-sm text-slate-600">On iPhone or iPad, open this site in Safari, tap Share, then Add to Home Screen. On Android, use the install button or your browser’s menu and choose Install app or Add to Home screen.</p>
          {message && <p role="status" className="mt-2 text-sm text-slate-600">{message}</p>}
        </>}
      </section>
      <section className="card p-6"><h2 className="section-title">Public website</h2><p className="mt-2 text-sm text-slate-500">Open the customer-facing RAFNA website in a new tab.</p><a className="btn-secondary mt-4" href={PUBLIC_SITE_URL} target="_blank" rel="noreferrer">View live website <ExternalLink size={15}/></a></section>
      <section className="card p-6"><h2 className="section-title">Account & security</h2><p className="mt-2 text-sm text-slate-500">Manage your password, authenticator and sessions.</p><Link className="btn-secondary mt-4" to="/security"><ShieldCheck size={15}/> Security settings</Link></section>
    </div></>;
}
