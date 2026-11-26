import type { Route } from './+types/avanco.share';
import { seo } from '@/lib/seo';
import { pocketbaseAdmin } from '@/lib/pocketbase-client.server';
import { AvancoShareView } from '@/components/avanco/avanco-share-view';

type PbRecord = Record<string, any> & { id: string; collectionId: string; expand?: Record<string, PbRecord> };

export function meta({ matches, location }: Route.MetaArgs) {
	return seo({ matches, location }, {
		title: 'AVANÇO · Galeria compartilhada | Plataforma Modular de Gestão',
		description: 'Galeria de fotografias de aparições de marcas na televisão.',
	});
}

export async function loader({ params }: Route.LoaderArgs) {
	const token = params.token;
	if (!token) return { valid: false as const, reason: 'Link inválido.' };

	try {
		const shares = await pocketbaseAdmin.listRecords<PbRecord>('avanco_shares', {
			filter: pocketbaseAdmin.filter('token = {:token}', { token }),
			perPage: 1,
		});
		const share = shares.items[0];
		if (!share) return { valid: false as const, reason: 'Link não encontrado ou revogado.' };

		if (share.expires_at) {
			const exp = new Date(share.expires_at);
			if (!isNaN(exp.getTime()) && exp.getTime() < Date.now()) {
				return { valid: false as const, reason: 'Este link compartilhável expirou.' };
			}
		}

		const brand = await pocketbaseAdmin.getRecord<PbRecord>('avanco_brands', share.brand);
		const adsResult = await pocketbaseAdmin.listRecords<PbRecord>('avanco_ads', {
			filter: pocketbaseAdmin.filter('brand = {:brand}', { brand: share.brand }),
			sort: '-occurred_at',
			expand: 'broadcaster,owner',
			perPage: 500,
		});
		const fileToken = await pocketbaseAdmin.getFileToken();
		const pbUrl = process.env.POCKETBASE_URL || 'http://localhost:8090';

		return {
			valid: true as const,
			brandName: brand.name as string,
			brandNotes: (brand.notes as string) || '',
			ads: adsResult.items.map((a) => ({
				id: a.id as string,
				broadcasterName: (a.expand?.broadcaster?.name as string) || '—',
				occurredAt: a.occurred_at as string,
				notes: (a.notes as string) || '',
				photoUrl: `${pbUrl}/api/files/${a.collectionId}/${a.id}/${a.photo}?token=${fileToken}`,
			})),
		};
	} catch {
		return { valid: false as const, reason: 'Não foi possível carregar a galeria.' };
	}
}

export default function AvancoSharePage({ loaderData }: Route.ComponentProps) {
	return <AvancoShareView data={loaderData} />;
}
