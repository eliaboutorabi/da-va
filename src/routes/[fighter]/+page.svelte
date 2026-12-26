<script lang="ts">
	import Atelier from '../Atelier.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

{#key data.id}
	<Atelier id={data.id} />
{/key}
