import { ExternalLink, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../components/ui/primitives';
import { PUBLIC_SITE_URL } from '../lib/supabase';

export default function Settings() {
  return <><PageHeader title="Settings" subtitle="Your RAFNA administration workspace." />
    <div className="grid gap-4 md:grid-cols-2">
      <section className="card p-6"><h2 className="section-title">Public website</h2><p className="mt-2 text-sm text-slate-500">Open the customer-facing RAFNA website in a new tab.</p><a className="btn-secondary mt-4" href={PUBLIC_SITE_URL} target="_blank" rel="noreferrer">View live website <ExternalLink size={15}/></a></section>
      <section className="card p-6"><h2 className="section-title">Account & security</h2><p className="mt-2 text-sm text-slate-500">Manage your password, authenticator and sessions.</p><Link className="btn-secondary mt-4" to="/security"><ShieldCheck size={15}/> Security settings</Link></section>
    </div></>;
}
