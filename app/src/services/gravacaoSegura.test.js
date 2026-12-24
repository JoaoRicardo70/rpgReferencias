import { describe, it, expect, beforeEach } from 'vitest';
import { usarArmazemDeGravacao, iniciarSessaoSegura, guardarPedacoSeguro, atualizarSessaoSegura, montarArquivoSeguro, apagarSessaoSegura, listarSessoesInterrompidas } from './gravacaoSegura';

function armazemMemoria() {
    const lojas = { sessoes: new Map(), pedacos: new Map() };
    return {
        async por(n, k, v) { lojas[n].set(k, v); },
        async pegar(n, k) { return lojas[n].get(k); },
        async listar(n, prefixo = '') { return [...lojas[n]].filter(([k]) => k.startsWith(prefixo)); },
        async apagar(n, prefixo) { [...lojas[n].keys()].forEach(k => { if (k.startsWith(prefixo)) lojas[n].delete(k); }); },
        lojas,
    };
}
const textoDoBlob = (b) => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsText(b); });

let arm;
beforeEach(() => { arm = armazemMemoria(); usarArmazemDeGravacao(arm); });

describe('💾 gravação à prova de queda', () => {
    it('guarda os pedaços e monta o arquivo na ordem, com o tipo certo', async () => {
        const id = await iniciarSessaoSegura({ inicio: 1000, tipo: 'video/mp4;codecs=avc1', extensao: 'mp4', mesa: 'M1', nome: 'natsu' });
        expect(id).toBe('g1000');
        for (let i = 11; i >= 0; i--) await guardarPedacoSeguro(id, i, new Blob([String.fromCharCode(97 + i)]));
        const { meta, blob, quantos } = await montarArquivoSeguro(id);
        expect(quantos).toBe(12);
        expect(blob.type).toBe('video/mp4');
        expect(await textoDoBlob(blob)).toBe('abcdefghijkl');
        expect(meta.mesa).toBe('M1');
    });
    it('guarda o progresso da transcrição e lista o que caiu no meio (menos a sessão atual)', async () => {
        const a = await iniciarSessaoSegura({ inicio: 1 });
        const b = await iniciarSessaoSegura({ inicio: 2 });
        await atualizarSessaoSegura(a, (s) => ({ ...s, linhas: [{ t: 5, nome: 'Ana', texto: 'oi' }] }));
        const lista = await listarSessoesInterrompidas(b);
        expect(lista.map(s => s.id)).toEqual([a]);
        expect(lista[0].linhas).toHaveLength(1);
    });
    it('apagar limpa a sessão e os pedaços dela, sem mexer nas outras', async () => {
        const a = await iniciarSessaoSegura({ inicio: 1 });
        const b = await iniciarSessaoSegura({ inicio: 2 });
        await guardarPedacoSeguro(a, 0, new Blob(['x']));
        await guardarPedacoSeguro(b, 0, new Blob(['y']));
        await apagarSessaoSegura(a);
        expect([...arm.lojas.pedacos.keys()]).toEqual(['g2|00000000']);
        expect((await listarSessoesInterrompidas()).map(s => s.id)).toEqual([b]);
    });
    it('sem banco (navegador recusou) nada quebra: devolve null/false/[]', async () => {
        const quebrado = { por: async () => { throw new Error('x'); }, pegar: async () => { throw new Error('x'); }, listar: async () => { throw new Error('x'); }, apagar: async () => { throw new Error('x'); } };
        usarArmazemDeGravacao(quebrado);
        expect(await iniciarSessaoSegura({ inicio: 1 })).toBeNull();
        expect(await guardarPedacoSeguro('g1', 0, new Blob(['x']))).toBe(false);
        expect(await guardarPedacoSeguro(null, 0, new Blob(['x']))).toBe(false);
        await expect(atualizarSessaoSegura('g1', {})).resolves.toBeUndefined();
        expect(await listarSessoesInterrompidas()).toEqual([]);
        await expect(apagarSessaoSegura('g1')).resolves.toBeUndefined();
    });
});
