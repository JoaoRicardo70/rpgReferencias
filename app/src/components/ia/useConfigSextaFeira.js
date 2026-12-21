// ⚙️ Sexta-Feira: gravar a configuração da mesa (chave e modelo do Gemini; voz da Microsoft). Só Mestre/Co-Mestre.
// Saiu de AIFormContext.jsx, que usa este hook e entrega as duas funções no contexto (mesmo comportamento).
import { useCallback } from 'react';
import { ref, set, update, runTransaction } from 'firebase/database';
import { db } from '../../services/firebase-config';
import useStore from '../../stores/useStore';
import { MODELO_GEMINI_PADRAO } from '../../core/sextaFeira';
import { normalizarRegiaoAzure } from '../../core/vozAzure';

export default function useConfigSextaFeira({ isMestre, mesaId }) {
    // ⚙️ Config da Sexta-Feira na mesa (só Mestre/Co-Mestre). Lida por hooks/useSextaFeiraMesa.js.
    const salvarConfigSextaFeira = useCallback(async ({ chaveGemini, modelo }) => {
        if (!isMestre || !mesaId || !db) return false;
        const chave = String(chaveGemini || '').trim();
        // A voz da Microsoft mora no mesmo nó: trocar ou remover a chave do Gemini não apaga a dela.
        const atual = useStore.getState().sextaFeiraConfig || {};
        const vozAzure = atual.chaveAzure && atual.regiaoAzure ? { chaveAzure: atual.chaveAzure, regiaoAzure: atual.regiaoAzure } : null;
        const novaConfig = chave
            ? { chaveGemini: chave, modelo: String(modelo || '').trim() || MODELO_GEMINI_PADRAO, ...(vozAzure || {}), atualizadoEm: Date.now() }
            : (vozAzure ? { ...vozAzure, atualizadoEm: Date.now() } : null);
        await set(ref(db, `mesas/${mesaId}/sextaFeira/config`), novaConfig);
        // Status "online" na hora, sem depender da escuta (ex.: escuta recusada antes de as regras mudarem).
        useStore.getState().setSextaFeiraConfig(novaConfig);
        return true;
    }, [isMestre, mesaId]);

    // 🎙️ Voz natural da Microsoft (Azure): chave + região, no mesmo nó da config (só Mestre). Chave vazia = remove.
    const salvarVozAzureSexta = useCallback(async ({ chaveAzure, regiaoAzure }) => {
        if (!isMestre || !mesaId || !db) return false;
        const chave = String(chaveAzure || '').trim();
        const regiao = normalizarRegiaoAzure(regiaoAzure);
        const caminho = ref(db, `mesas/${mesaId}/sextaFeira/config`);
        const anterior = useStore.getState().sextaFeiraConfig || {};
        if (chave && !regiao) return false; // chave sem região válida: não salva (nem apaga)
        if (chave && regiao) {
            const campos = { chaveAzure: chave, regiaoAzure: regiao, atualizadoEm: Date.now() };
            await update(caminho, campos);
            useStore.getState().setSextaFeiraConfig({ ...anterior, ...campos });
            return true;
        }
        // Remover: só os campos da voz (nunca o nó inteiro: a chave do Gemini pode existir mesmo sem a escuta ter chegado).
        await update(caminho, { chaveAzure: null, regiaoAzure: null });
        // Sem chave nenhuma, o que sobra no nó (atualizadoEm, modelo) não serve para nada: apaga o nó. Só confere o que está no servidor
        // (a chave do Gemini pode existir sem a escuta ter chegado): sem cópia local, não mexe.
        try { Promise.resolve(runTransaction(caminho, (atual) => (atual && !atual.chaveGemini && !atual.chaveAzure ? null : undefined))).catch(() => {}); } catch (e) { /* limpeza é opcional */ }
        const restante = { ...anterior };
        delete restante.chaveAzure;
        delete restante.regiaoAzure;
        useStore.getState().setSextaFeiraConfig(Object.keys(restante).length ? restante : null);
        return true;
    }, [isMestre, mesaId]);

    return { salvarConfigSextaFeira, salvarVozAzureSexta };
}
