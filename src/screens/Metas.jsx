import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { motion } from 'framer-motion'
import { Plus, Trash2, CheckCircle2, CalendarClock } from 'lucide-react'
import { metasAtivas, transacoesAtivas, apagarMeta } from '../db/db'
import Modal from '../components/Modal'
import EmptyState from '../components/EmptyState'
import NovaMetaModal from '../components/NovaMetaModal'
import AdicionarMetaModal from '../components/AdicionarMetaModal'
import { formatarMoeda, formatarData } from '../utils/constants'

// Quanto guardar por mês para chegar à data-alvo (null se não houver data ou a meta já estiver concluída).
function planoMensal(m) {
  if (!m.dataAlvo || m.valorAtual >= m.valorAlvo) return null
  const falta = m.valorAlvo - m.valorAtual
  const fim = new Date(m.dataAlvo)
  const hoje = new Date()
  const meses = (fim.getFullYear() - hoje.getFullYear()) * 12 + (fim.getMonth() - hoje.getMonth())
  if (fim < hoje && meses <= 0 && fim.toDateString() !== hoje.toDateString()) return { atrasada: true, fim }
  const n = Math.max(1, meses)
  return { porMes: Math.ceil(falta / n), n, fim }
}

export default function Metas({ modo, aoMensagem }) {
  const metas = useLiveQuery(() => metasAtivas(), [])
  const transacoes = useLiveQuery(() => transacoesAtivas(), [])
  const [nova, setNova] = useState(false)
  const [adicionar, setAdicionar] = useState(null)
  const [apagar, setApagar] = useState(null)
  const [destino, setDestino] = useState('devolver')

  // Saldo total (sem filtro de período) do modo actual
  const saldo = useMemo(
    () => (transacoes || []).filter((t) => t.modo === modo).reduce((s, t) => s + (t.tipo === 'receita' ? t.valor : -t.valor), 0),
    [transacoes, modo]
  )

  // Quanto já foi depositado em cada meta (só depósitos ligados à meta)
  const depositado = useMemo(() => {
    const mapa = {}
    ;(transacoes || []).forEach((t) => { if (t.metaId) mapa[t.metaId] = (mapa[t.metaId] || 0) + t.valor })
    return mapa
  }, [transacoes])

  const totalGuardado = useMemo(() => (metas || []).reduce((s, m) => s + m.valorAtual, 0), [metas])

  function pedirApagar(m) {
    setDestino('devolver')
    setApagar(m)
  }

  async function confirmarApagar() {
    const devolve = (depositado[apagar.id] || 0) > 0 && destino === 'devolver'
    await apagarMeta(apagar.id, destino)
    setApagar(null)
    aoMensagem(devolve ? 'Meta apagada e valor devolvido ao saldo' : 'Meta apagada')
  }

  const valorLigado = apagar ? depositado[apagar.id] || 0 : 0

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-sora text-xl font-bold tracking-tight">Metas de poupança</h2>
        <motion.button whileTap={{ scale: 0.97 }} onClick={() => setNova(true)} className="btn-primario flex items-center gap-1 whitespace-nowrap !px-4">
          <Plus size={18} /> Nova
        </motion.button>
      </div>

      {metas && metas.length > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-3xl bg-cartao px-4 py-3 shadow-soft dark:bg-cartao-dark">
          <p className="text-sm text-textosec dark:text-textosec-dark">Guardado nas metas</p>
          <p className="font-sora text-base font-bold">{formatarMoeda(totalGuardado)}</p>
        </div>
      )}

      {metas && metas.length === 0 ? (
        <EmptyState titulo="Ainda sem metas" texto="Cria uma meta e vai juntando dinheiro para ela." />
      ) : (
        <ul className="space-y-3">
          {(metas || []).map((m, i) => {
            const pct = Math.min(100, Math.round((m.valorAtual / m.valorAlvo) * 100))
            const concluida = m.valorAtual >= m.valorAlvo
            const plano = planoMensal(m)
            return (
              <motion.li
                key={m.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i, 8) * 0.04 }}
                className="rounded-3xl bg-cartao p-4 shadow-soft dark:bg-cartao-dark"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="min-w-0 break-words font-sora font-bold">{m.nome}</h3>
                  <button onClick={() => pedirApagar(m)} aria-label={`Apagar meta ${m.nome}`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-textosec dark:text-textosec-dark">
                    <Trash2 size={18} />
                  </button>
                </div>
                <div className="mt-2 h-3 overflow-hidden rounded-full bg-borda dark:bg-borda-dark">
                  <motion.div
                    className={`h-full rounded-full bg-gradient-to-r ${concluida ? 'from-verde to-verde-dark' : 'from-dourado to-rosa'}`}
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ duration: 0.8, ease: 'easeOut' }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="min-w-0 break-words text-sm text-textosec dark:text-textosec-dark">
                    {formatarMoeda(m.valorAtual)} de {formatarMoeda(m.valorAlvo)}{' '}
                    <span className={`font-semibold ${concluida ? 'text-verde-dark dark:text-verde' : 'text-rosa-dark dark:text-rosa'}`}>({pct}%)</span>
                  </p>
                  {concluida ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-verde-light px-3 py-2 text-sm font-semibold text-verde-dark dark:bg-verde/15 dark:text-verde">
                      <CheckCircle2 size={16} /> Concluída
                    </span>
                  ) : (
                    <motion.button whileTap={{ scale: 0.97 }} onClick={() => setAdicionar(m)} className="btn-secundario shrink-0 !px-4 text-sm">
                      Adicionar
                    </motion.button>
                  )}
                </div>
                {plano && (
                  <p className="mt-2 flex items-start gap-1.5 break-words text-xs text-textosec dark:text-textosec-dark">
                    <CalendarClock size={14} className="mt-0.5 shrink-0" />
                    {plano.atrasada
                      ? `O prazo (${formatarData(plano.fim.toISOString())}) já passou. Podes continuar a juntar ou apagar a meta.`
                      : plano.n === 1
                        ? `Guarda ${formatarMoeda(plano.porMes)} até ${formatarData(plano.fim.toISOString())}.`
                        : `Guarda ${formatarMoeda(plano.porMes)} por mês até ${formatarData(plano.fim.toISOString())}.`}
                  </p>
                )}
              </motion.li>
            )
          })}
        </ul>
      )}

      <NovaMetaModal aberto={nova} aoFechar={() => setNova(false)} aoMensagem={aoMensagem} />
      <AdicionarMetaModal meta={adicionar} modo={modo} saldo={saldo} aoFechar={() => setAdicionar(null)} aoMensagem={aoMensagem} />

      <Modal aberto={!!apagar} aoFechar={() => setApagar(null)} titulo="Apagar meta?">
        {valorLigado > 0 ? (
          <div className="space-y-3">
            <p className="break-words text-sm text-textosec dark:text-textosec-dark">
              Tens <b className="text-texto dark:text-texto-dark">{formatarMoeda(valorLigado)}</b> guardados em "{apagar?.nome}". O que fazemos a este dinheiro?
            </p>
            <div role="radiogroup" aria-label="Destino do dinheiro" className="space-y-2">
              {[
                { id: 'devolver', t: 'Devolver ao saldo', d: `${formatarMoeda(valorLigado)} voltam ao teu saldo e os depósitos saem do histórico.` },
                { id: 'gasto', t: 'Já gastei este dinheiro', d: 'A meta desaparece e os depósitos ficam no histórico como gasto.' }
              ].map((o) => {
                const on = destino === o.id
                return (
                  <button
                    key={o.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setDestino(o.id)}
                    className={`flex w-full items-start gap-3 rounded-2xl border p-3 text-left transition-colors ${on ? 'border-rosa bg-rosa-light dark:bg-rosa/15' : 'border-borda bg-cartao dark:border-borda-dark dark:bg-cartao-dark'}`}
                  >
                    <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${on ? 'border-rosa-dark dark:border-rosa' : 'border-textosec dark:border-textosec-dark'}`}>
                      {on && <span className="h-2.5 w-2.5 rounded-full bg-rosa-dark dark:bg-rosa" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">{o.t}</span>
                      <span className="block text-xs text-textosec dark:text-textosec-dark">{o.d}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        ) : (
          <p className="mb-1 break-words text-sm text-textosec dark:text-textosec-dark">Vais apagar a meta "{apagar?.nome}".</p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <motion.button whileTap={{ scale: 0.97 }} onClick={confirmarApagar} className="min-h-[44px] flex-1 rounded-2xl bg-red-600 px-5 font-semibold text-white">Apagar</motion.button>
          <motion.button whileTap={{ scale: 0.97 }} onClick={() => setApagar(null)} className="btn-secundario flex-1">Cancelar</motion.button>
        </div>
      </Modal>
    </div>
  )
}
