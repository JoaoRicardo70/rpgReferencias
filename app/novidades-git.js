import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// 🆕 As últimas mudanças do projeto, direto do histórico do git, para a Sexta-Feira contar (src/core/novidades.js). Roda na hora de montar o
// site (vite.config.js): cada commit entra sozinho, de quem for. Sem git, nada quebra.
// O deploy baixa só o último commit: os anteriores vêm de novidades-base.json, a cópia que `node novidades-git.js` (nesta pasta) atualiza antes
// de cada entrega. Se um dia o deploy baixar o histórico (fetch-depth no checkout), a cópia deixa de fazer falta.
// Só título, descrição, data e apelido de quem fez: o e-mail nunca é lido.
const QUANTAS = 40;
const MAX_DESCRICAO = 500;
const CAMPO = '\x1f';
const FIM = '\x1e';

export function lerCommits(saida) {
    return String(saida || '').split(FIM).map(c => c.trim()).filter(Boolean).map((c) => {
        const [data = '', autor = '', titulo = '', corpo = ''] = c.split(CAMPO).map(p => p.trim());
        const descricao = corpo.split('\n').filter(l => !/^(?:co-authored-by|signed-off-by|claude-session|generated with)\b/i.test(l.trim())).join('\n').replace(/https?:\/\/\S+|\S+@\S+\.\S+/g, '').trim();
        return { data, autor: autor.replace(/@\S*/, ''), titulo, ...(descricao ? { descricao: descricao.length > MAX_DESCRICAO ? `${descricao.slice(0, MAX_DESCRICAO).replace(/\s+\S*$/, '')}…` : descricao } : {}) };
    }).filter(n => n.titulo && !Number.isNaN(Date.parse(n.data)));
}

const COPIA = new URL('./novidades-base.json', import.meta.url);
function daCopia() {
    try { const l = JSON.parse(readFileSync(COPIA, 'utf8')); return Array.isArray(l) ? l : []; } catch (e) { return []; }
}
function doGit() {
    try {
        return lerCommits(execFileSync('git', ['log', `-${QUANTAS}`, '--no-merges', '--format=%aI%x1f%an%x1f%s%x1f%b%x1e'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
    } catch (e) {
        return [];
    }
}
// O git manda; a cópia completa o que ele não tem. Mesma data e mesmo título = mesmo commit.
export function juntarNovidades(git, copia) {
    const vistos = new Set();
    return [...git, ...copia]
        .filter((n) => { const k = `${Date.parse(n.data)}|${n.titulo}`; if (vistos.has(k)) return false; vistos.add(k); return true; })
        .sort((a, b) => Date.parse(b.data) - Date.parse(a.data)).slice(0, QUANTAS);
}
export const novidadesDoGit = () => juntarNovidades(doGit(), daCopia());

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) writeFileSync(COPIA, `${JSON.stringify(novidadesDoGit(), null, 1)}\n`);
