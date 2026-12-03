import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { db } from '../../core/db/database'

const TODAY = new Date().toISOString().slice(0, 10)

const C = {
  lavender:  '#6F7ED6',
  lilac:     '#DBBFEE',
  orange:    '#FD7746',
  amber:     '#FEC355',
  offwhite:  'var(--fx-b-f0eeea, #F0EEEA)',
  text:      'var(--fx-t-1a1a2e, #1a1a2e)',
  textLight: '#8b89a0',
  card:      'var(--fx-b-f7f6f4, #F7F6F4)',
  border:    'var(--fx-l-c8c0dc-20, rgba(200,192,220,0.20))',
}

const HUMEUR_LABEL: Record<number, string> = {
  1: 'Épuisé', 2: 'Difficile', 3: 'Moyen', 4: 'Correct',
  5: 'Bien', 6: 'Très bien', 7: 'Excellent',
}
const HUMEUR_COLOR: Record<number, string> = {
  1: '#FD7746', 2: '#FD7746', 3: '#FEC355',
  4: '#FEC355', 5: '#6F7ED6', 6: '#6F7ED6', 7: '#6F7ED6',
}

function SectionHeader({
  icon, label, color, count, onClick,
}: {
  icon: React.ReactNode; label: string; color: string; count?: number; onClick: () => void
}) {
  return (
    <button onClick={onClick} style={{
      width: '100%', display: 'flex', alignItems: 'center', gap: 10,
      padding: '13px 16px',
      background: `${color}12`,
      border: 'none', cursor: 'pointer', textAlign: 'left',
      borderBottom: `1px solid ${color}18`,
      WebkitTapHighlightColor: 'transparent',
    }}>
      <div style={{
        width: 30, height: 30, borderRadius: 9, background: color, flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        boxShadow: `0 2px 8px ${color}44`,
      }}>
        {icon}
      </div>
      <span style={{ flex: 1, fontSize: 14, fontWeight: 700, color, letterSpacing: '-0.1px' }}>
        {label}
      </span>
      {count !== undefined && count > 0 && (
        <span style={{
          fontSize: 11, fontWeight: 700, color: 'white',
          background: color, padding: '2px 8px', borderRadius: 20,
          boxShadow: `0 1px 6px ${color}44`,
        }}>
          {count}
        </span>
      )}
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
        <path d="M9 18l6-6-6-6" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    </button>
  )
}

const card: React.CSSProperties = {
  background: C.card,
  borderRadius: 20,
  border: `1px solid ${C.border}`,
  boxShadow: '0 1px 8px rgba(100,90,150,0.06)',
  overflow: 'hidden',
  marginBottom: 16,
}

const row = (last: boolean): React.CSSProperties => ({
  display: 'flex', alignItems: 'center', gap: 14,
  padding: '12px 16px',
  borderBottom: last ? 'none' : `1px solid ${C.border}`,
  cursor: 'pointer',
})

export default function NousHub() {
  const navigate = useNavigate()

  const membres = useLiveQuery(() =>
    db.membres.filter(m => m.actif && !m.deletedAt).toArray()
  )
  const humeur = useLiveQuery(() =>
    db.humeurs.filter(h => h.date === TODAY && !h.deletedAt).first()
  )
  const pensees = useLiveQuery(() =>
    db.pensees.filter(p => !p.archive && !p.deletedAt && p.statut === 'active').toArray()
  )

  const moodColor = humeur ? (HUMEUR_COLOR[humeur.valeur] ?? C.lavender) : C.lavender
  const moodGradient = humeur
    ? `linear-gradient(135deg, ${moodColor}dd, ${moodColor}99)`
    : `linear-gradient(135deg, ${C.lavender}, ${C.lilac})`

  return (
    <div style={{
      minHeight: '100dvh',
      background: 'var(--fx-b-ffffff, #ffffff)',
      padding: '28px 16px 100px',
      fontFamily: 'var(--font-sans, -apple-system, BlinkMacSystemFont, sans-serif)',
    }}>

      <h1 style={{ fontSize: 32, fontWeight: 800, color: C.text, letterSpacing: '-1px', margin: '0 0 4px' }}>
        Nous
      </h1>
      <p style={{ fontSize: 13, color: C.textLight, margin: '0 0 28px', fontWeight: 400 }}>
        Espace personnel et famille
      </p>

      {/* ── Myself — mood hero ── */}
      <div style={{ ...card, background: 'transparent', border: 'none', boxShadow: 'none' }}>
        <div onClick={() => navigate('/myself')} style={{
          background: moodGradient,
          borderRadius: 20,
          padding: '20px 20px',
          cursor: 'pointer',
          position: 'relative', overflow: 'hidden',
          boxShadow: `0 6px 28px ${moodColor}44`,
          display: 'flex', alignItems: 'center', gap: 16,
          WebkitTapHighlightColor: 'transparent',
        }}>
          <div style={{ position: 'absolute', right: -18, top: -18, width: 90, height: 90, borderRadius: '50%', background: 'rgba(255,255,255,0.08)', pointerEvents: 'none' }} />
          <div style={{ position: 'absolute', right: 28, bottom: -22, width: 56, height: 56, borderRadius: '50%', background: 'rgba(255,255,255,0.05)', pointerEvents: 'none' }} />

          {/* Icon */}
          <div style={{
            width: 50, height: 50, borderRadius: 14, flexShrink: 0,
            background: 'rgba(255,255,255,0.20)', backdropFilter: 'blur(8px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            position: 'relative',
          }}>
            {humeur?.icone ? (
              <span style={{ fontSize: 24 }}>{humeur.icone}</span>
            ) : (
              <svg width="24" height="24" viewBox="0 0 512 512" fill="white">
                <path d="M453.122,79.012a128,128,0,0,0-181.087.068l-15.511,15.7L241.142,79.114l-.1-.1a128,128,0,0,0-181.02,0l-6.91,6.91a128,128,0,0,0,0,181.019L235.485,449.314l20.595,21.578.491-.492.533.533L276.4,450.574,460.032,266.94a128.147,128.147,0,0,0,0-181.019ZM437.4,244.313,256.571,425.146,75.738,244.313a96,96,0,0,1,0-135.764l6.911-6.91a96,96,0,0,1,135.713-.051l38.093,38.787,38.274-38.736a96,96,0,0,1,135.765,0l6.91,6.909A96.11,96.11,0,0,1,437.4,244.313Z"/>
              </svg>
            )}
          </div>

          {/* Text */}
          <div style={{ position: 'relative', flex: 1 }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: 'rgba(255,255,255,0.65)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 4 }}>
              Humeur
            </div>
            {humeur ? (
              <>
                <div style={{ fontSize: 22, fontWeight: 800, color: 'white', letterSpacing: '-0.5px', lineHeight: 1.1 }}>
                  {HUMEUR_LABEL[humeur.valeur]}
                </div>
                <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.70)', marginTop: 4 }}>
                  {humeur.momentFort || 'Humeur du jour'}
                </div>
              </>
            ) : (
              <>
                <div style={{ fontSize: 19, fontWeight: 700, color: 'white', letterSpacing: '-0.3px' }}>
                  Comment tu vas aujourd'hui ?
                </div>
                <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.60)', marginTop: 4 }}>
                  Humeur non saisie — appuie pour saisir
                </div>
              </>
            )}
          </div>

          {/* Chevron */}
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" style={{ position: 'relative', flexShrink: 0 }}>
            <path d="M9 18l6-6-6-6" stroke="rgba(255,255,255,0.7)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </div>
      </div>

      {/* ── Famille ── */}
      <div style={card}>
        <SectionHeader
          onClick={() => navigate('/famille')}
          label="Famille"
          color={C.lilac.replace('#', '') === 'DBBFEE' ? '#9b72cf' : C.lilac}
          count={membres?.length}
          icon={
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
              <path fillRule="evenodd" clipRule="evenodd" d="M12 2.75C11.3096 2.75 10.75 3.30964 10.75 4C10.75 4.69036 11.3096 5.25 12 5.25C12.6904 5.25 13.25 4.69036 13.25 4C13.25 3.30964 12.6904 2.75 12 2.75ZM9.25 4C9.25 2.48122 10.4812 1.25 12 1.25C13.5188 1.25 14.75 2.48122 14.75 4C14.75 5.51878 13.5188 6.75 12 6.75C10.4812 6.75 9.25 5.51878 9.25 4ZM16.9894 7.16382C18.4102 6.85936 19.75 7.94247 19.75 9.39553C19.75 10.3779 19.1214 11.2501 18.1894 11.5608L16.0141 12.2859C15.877 12.3316 15.795 12.3591 15.7342 12.3821C15.6957 12.3966 15.6795 12.4044 15.6756 12.4063C15.5935 12.4582 15.5488 12.5528 15.561 12.6491C15.562 12.6534 15.5663 12.6709 15.5795 12.7098C15.6004 12.7714 15.6313 12.8522 15.6832 12.987L16.93 16.2287C17.4901 17.6849 16.4152 19.25 14.8549 19.25C14.0571 19.25 13.3205 18.8225 12.9246 18.1298L12 16.5117L11.0754 18.1298C10.6795 18.8225 9.94287 19.25 9.14506 19.25C7.58484 19.25 6.50994 17.6849 7.07002 16.2287L8.31681 12.987C8.36869 12.8522 8.3996 12.7714 8.42051 12.7098C8.43373 12.6709 8.43803 12.6534 8.43901 12.6491C8.4512 12.5528 8.40652 12.4582 8.32443 12.4063C8.32052 12.4044 8.30434 12.3966 8.26583 12.3821C8.20501 12.3591 8.12301 12.3316 7.98592 12.2859L5.81062 11.5608C4.87863 11.2501 4.25 10.3779 4.25 9.39553C4.25 7.94247 5.58979 6.85936 7.0106 7.16382L8.90817 7.57044C9.01467 7.59326 9.06443 7.60392 9.11353 7.61407C11.0177 8.00795 12.9823 8.00795 14.8865 7.61407C14.9356 7.60392 14.9853 7.59326 15.0918 7.57044L16.9894 7.16382ZM18.25 9.39553C18.25 8.89743 17.7907 8.52615 17.3037 8.63052L15.4034 9.03773C15.3006 9.05975 15.2453 9.0716 15.1903 9.08298C13.0857 9.51831 10.9143 9.51831 8.80969 9.08298C8.7547 9.0716 8.69947 9.05977 8.59688 9.03779L6.69631 8.63052C6.20927 8.52615 5.75 8.89743 5.75 9.39553C5.75 9.73228 5.96549 10.0313 6.28497 10.1378L8.46026 10.8629C8.47839 10.8689 8.49661 10.8749 8.5149 10.881C8.72048 10.9491 8.93409 11.0199 9.1102 11.1286C9.69929 11.4922 10.0186 12.169 9.92485 12.8548C9.89681 13.0599 9.81566 13.2698 9.73756 13.4718C9.73061 13.4898 9.72369 13.5077 9.71683 13.5255L8.47004 16.7672C8.28784 17.2409 8.63751 17.75 9.14506 17.75C9.40459 17.75 9.64422 17.6109 9.77299 17.3856L11.3488 14.6279C11.4823 14.3942 11.7309 14.25 12 14.25C12.2691 14.25 12.5177 14.3942 12.6512 14.6279L14.227 17.3856C14.3558 17.6109 14.5954 17.75 14.8549 17.75C15.3625 17.75 15.7122 17.2409 15.53 16.7672L14.2832 13.5255C14.2763 13.5077 14.2694 13.4898 14.2624 13.4718C14.1843 13.2698 14.1032 13.0599 14.0751 12.8548C13.9814 12.169 14.3007 11.4922 14.8898 11.1286C15.0659 11.0199 15.2795 10.9491 15.4851 10.881C15.5034 10.8749 15.5216 10.8689 15.5397 10.8629L17.715 10.1378C18.0345 10.0313 18.25 9.73228 18.25 9.39553ZM5.21639 14.1631C5.40245 14.5332 5.25328 14.984 4.88321 15.1701C3.36229 15.9348 2.75 16.7949 2.75 17.5C2.75 18.2637 3.47401 19.2048 5.23671 19.998C6.929 20.7596 9.31951 21.25 12 21.25C14.6805 21.25 17.071 20.7596 18.7633 19.998C20.526 19.2048 21.25 18.2637 21.25 17.5C21.25 16.7949 20.6377 15.9348 19.1168 15.1701C18.7467 14.984 18.5975 14.5332 18.7836 14.1631C18.9697 13.793 19.4205 13.6439 19.7906 13.8299C21.4366 14.6575 22.75 15.9 22.75 17.5C22.75 19.2216 21.2354 20.5305 19.3788 21.3659C17.4518 22.2331 14.8424 22.75 12 22.75C9.15764 22.75 6.54815 22.2331 4.62116 21.3659C2.76457 20.5305 1.25 19.2216 1.25 17.5C1.25 15.9 2.5634 14.6575 4.20941 13.8299C4.57948 13.6439 5.03032 13.793 5.21639 14.1631Z" fill="white"/>
            </svg>
          }
        />

        {!membres || membres.length === 0 ? (
          <div style={{ padding: '16px', textAlign: 'center', color: C.textLight, fontSize: 13 }}>
            Aucun membre enregistré
          </div>
        ) : (
          <div style={{
            display: 'flex', gap: 20, overflowX: 'auto', padding: '16px 18px',
            scrollbarWidth: 'none',
          } as React.CSSProperties}>
            {membres.map(m => (
              <div key={m.id} onClick={() => navigate('/famille')} style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center',
                gap: 8, flexShrink: 0, cursor: 'pointer',
                WebkitTapHighlightColor: 'transparent',
              }}>
                <div style={{
                  width: 54, height: 54, borderRadius: '50%',
                  background: m.couleur || '#9b72cf',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: 'white', fontSize: 20, fontWeight: 700,
                  boxShadow: `0 4px 14px ${m.couleur || '#9b72cf'}55`,
                }}>
                  {m.prenom[0]?.toUpperCase()}
                </div>
                <span style={{
                  fontSize: 12, fontWeight: 500, color: C.text,
                  maxWidth: 56, textAlign: 'center',
                  whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                }}>
                  {m.prenom}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Pensées ── */}
      <div style={card}>
        <SectionHeader
          onClick={() => navigate('/pensees')}
          label="Pensées"
          color={C.lavender}
          count={pensees?.length}
          icon={
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
              <path fillRule="evenodd" clipRule="evenodd" d="M10.4606 1.25H13.5394C15.1427 1.24999 16.3997 1.24999 17.4039 1.34547C18.4274 1.44279 19.2655 1.64457 20.0044 2.09732C20.7781 2.57144 21.4286 3.22194 21.9027 3.99563C22.3554 4.73445 22.5572 5.57256 22.6545 6.59611C22.75 7.60029 22.75 8.85725 22.75 10.4606V11.5278C22.75 12.6691 22.75 13.564 22.7007 14.2868C22.6505 15.0223 22.5468 15.6344 22.3123 16.2004C21.7287 17.6093 20.6093 18.7287 19.2004 19.3123C18.3955 19.6457 17.4786 19.7197 16.2233 19.7413C15.7842 19.7489 15.5061 19.7545 15.2941 19.7779C15.096 19.7999 15.0192 19.832 14.9742 19.8582C14.9268 19.8857 14.8622 19.936 14.7501 20.0898C14.6287 20.2564 14.4916 20.4865 14.2742 20.8539L13.7321 21.7697C12.9585 23.0767 11.0415 23.0767 10.2679 21.7697L9.72579 20.8539C9.50835 20.4865 9.37122 20.2564 9.24985 20.0898C9.13772 19.936 9.07313 19.8857 9.02572 19.8582C8.98078 19.832 8.90399 19.7999 8.70588 19.7779C8.49387 19.7545 8.21575 19.7489 7.77666 19.7413C6.52138 19.7197 5.60454 19.6457 4.79957 19.3123C3.39066 18.7287 2.27128 17.6093 1.68769 16.2004C1.45323 15.6344 1.3495 15.0223 1.29932 14.2868C1.24999 13.564 1.25 12.6691 1.25 11.5278L1.25 10.4606C1.24999 8.85726 1.24999 7.60029 1.34547 6.59611C1.44279 5.57256 1.64457 4.73445 2.09732 3.99563C2.57144 3.22194 3.22194 2.57144 3.99563 2.09732C4.73445 1.64457 5.57256 1.44279 6.59611 1.34547C7.60029 1.24999 8.85726 1.24999 10.4606 1.25ZM7.25 9C7.25 8.58579 7.58579 8.25 8 8.25H16C16.4142 8.25 16.75 8.58579 16.75 9C16.75 9.41421 16.4142 9.75 16 9.75H8C7.58579 9.75 7.25 9.41421 7.25 9ZM7.25 12.5C7.25 12.0858 7.58579 11.75 8 11.75H13.5C13.9142 11.75 14.25 12.0858 14.25 12.5C14.25 12.9142 13.9142 13.25 13.5 13.25H8C7.58579 13.25 7.25 12.9142 7.25 12.5Z" fill="white"/>
            </svg>
          }
        />

        {!pensees || pensees.length === 0 ? (
          <div style={{ padding: '16px', textAlign: 'center', color: C.textLight, fontSize: 13 }}>
            Aucune pensée en attente
          </div>
        ) : (
          <>
            {pensees.slice(0, 4).map((p, i) => (
              <div key={p.id}
                style={{ ...row(i === Math.min(pensees.length, 4) - 1 && pensees.length <= 4), borderLeft: `3px solid ${C.lavender}88`, paddingLeft: 13 }}
                onClick={() => navigate('/pensees')}
              >
                <span style={{ flex: 1, fontSize: 14, color: C.text, lineHeight: 1.45, letterSpacing: '-0.1px' }}>
                  {p.contenu.length > 90 ? p.contenu.slice(0, 90) + '…' : p.contenu}
                </span>
                {p.aFaire && (
                  <span style={{
                    fontSize: 10, fontWeight: 700, flexShrink: 0,
                    color: C.lavender, background: `${C.lavender}18`,
                    padding: '2px 7px', borderRadius: 20,
                    letterSpacing: '0.04em', textTransform: 'uppercase',
                  }}>
                    à faire
                  </span>
                )}
              </div>
            ))}
            {pensees.length > 4 && (
              <div onClick={() => navigate('/pensees')} style={{
                padding: '10px', textAlign: 'center',
                fontSize: 12, color: C.lavender, cursor: 'pointer', fontWeight: 600,
              }}>
                + {pensees.length - 4} pensée{pensees.length - 4 > 1 ? 's' : ''} de plus
              </div>
            )}
          </>
        )}
      </div>

      {/* ── Paramètres ── */}
      <div style={card}>
        <SectionHeader
          onClick={() => navigate('/parametres')}
          label="Paramètres"
          color={C.textLight}
          icon={
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
              <path fillRule="evenodd" clipRule="evenodd" d="M12 8.25C9.92894 8.25 8.25 9.92893 8.25 12C8.25 14.0711 9.92894 15.75 12 15.75C14.0711 15.75 15.75 14.0711 15.75 12C15.75 9.92893 14.0711 8.25 12 8.25ZM9.75 12C9.75 10.7574 10.7574 9.75 12 9.75C13.2426 9.75 14.25 10.7574 14.25 12C14.25 13.2426 13.2426 14.25 12 14.25C10.7574 14.25 9.75 13.2426 9.75 12Z" fill="white"/>
              <path fillRule="evenodd" clipRule="evenodd" d="M11.9747 1.25C11.5303 1.24999 11.1592 1.24999 10.8546 1.27077C10.5375 1.29241 10.238 1.33905 9.94761 1.45933C9.27379 1.73844 8.73843 2.27379 8.45932 2.94762C8.31402 3.29842 8.27467 3.66812 8.25964 4.06996C8.24756 4.39299 8.08454 4.66251 7.84395 4.80141C7.60337 4.94031 7.28845 4.94673 7.00266 4.79568C6.64714 4.60777 6.30729 4.45699 5.93083 4.40743C5.20773 4.31223 4.47642 4.50819 3.89779 4.95219C3.64843 5.14353 3.45827 5.3796 3.28099 5.6434C3.11068 5.89681 2.92517 6.21815 2.70294 6.60307L2.67769 6.64681C2.45545 7.03172 2.26993 7.35304 2.13562 7.62723C1.99581 7.91267 1.88644 8.19539 1.84541 8.50701C1.75021 9.23012 1.94617 9.96142 2.39016 10.5401C2.62128 10.8412 2.92173 11.0602 3.26217 11.2741C3.53595 11.4461 3.68788 11.7221 3.68786 12C3.68785 12.2778 3.53592 12.5538 3.26217 12.7258C2.92169 12.9397 2.62121 13.1587 2.39007 13.4599C1.94607 14.0385 1.75012 14.7698 1.84531 15.4929C1.88634 15.8045 1.99571 16.0873 2.13552 16.3727C2.26983 16.6469 2.45535 16.9682 2.67758 17.3531L2.70284 17.3969C2.92507 17.7818 3.11058 18.1031 3.28089 18.3565C3.45817 18.6203 3.64833 18.8564 3.89769 19.0477C4.47632 19.4917 5.20763 19.6877 5.93073 19.5925C6.30717 19.5429 6.647 19.3922 7.0025 19.2043C7.28833 19.0532 7.60329 19.0596 7.8439 19.1986C8.08452 19.3375 8.24756 19.607 8.25964 19.9301C8.27467 20.3319 8.31403 20.7016 8.45932 21.0524C8.73843 21.7262 9.27379 22.2616 9.94761 22.5407C10.238 22.661 10.5375 22.7076 10.8546 22.7292C11.1592 22.75 11.5303 22.75 11.9747 22.75H12.0252C12.4697 22.75 12.8407 22.75 13.1454 22.7292C13.4625 22.7076 13.762 22.661 14.0524 22.5407C14.7262 22.2616 15.2616 21.7262 15.5407 21.0524C15.686 20.7016 15.7253 20.3319 15.7403 19.93C15.7524 19.607 15.9154 19.3375 16.156 19.1985C16.3966 19.0596 16.7116 19.0532 16.9974 19.2042C17.3529 19.3921 17.6927 19.5429 18.0692 19.5924C18.7923 19.6876 19.5236 19.4917 20.1022 19.0477C20.3516 18.8563 20.5417 18.6203 20.719 18.3565C20.8893 18.1031 21.0748 17.7818 21.297 17.3969L21.3223 17.3531C21.5445 16.9682 21.7301 16.6468 21.8644 16.3726C22.0042 16.0872 22.1135 15.8045 22.1546 15.4929C22.2498 14.7697 22.0538 14.0384 21.6098 13.4598C21.3787 13.1586 21.0782 12.9397 20.7378 12.7258C20.464 12.5538 20.3121 12.2778 20.3121 11.9999C20.3121 11.7221 20.464 11.4462 20.7377 11.2742C21.0783 11.0603 21.3788 10.8414 21.6099 10.5401C22.0539 9.96149 22.2499 9.23019 22.1547 8.50708C22.1136 8.19546 22.0043 7.91274 21.8645 7.6273C21.7302 7.35313 21.5447 7.03183 21.3224 6.64695L21.2972 6.60318C21.0749 6.21825 20.8894 5.89688 20.7191 5.64347C20.5418 5.37967 20.3517 5.1436 20.1023 4.95225C19.5237 4.50826 18.7924 4.3123 18.0692 4.4075C17.6928 4.45706 17.353 4.60782 16.9975 4.79572C16.7117 4.94679 16.3967 4.94036 16.1561 4.80144C15.9155 4.66253 15.7524 4.39297 15.7403 4.06991C15.7253 3.66808 15.686 3.2984 15.5407 2.94762C15.2616 2.27379 14.7262 1.73844 14.0524 1.45933C13.762 1.33905 13.4625 1.29241 13.1454 1.27077C12.8407 1.24999 12.4697 1.24999 12.0252 1.25H11.9747Z" fill="white"/>
            </svg>
          }
        />
      </div>

    </div>
  )
}
