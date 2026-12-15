import { ArrowDownToLine, ArrowUpFromLine, Undo2, Waves } from "@/components/icons";
import { ActionButton } from "@/components/form";
import { registerMovement } from "@/server/dock-actions";

// Testo del pulsante; nei pulsanti grandi (banchina) una riga sotto dice cosa succede, così uscita e partenza non si confondono.
function Label({ title, hint, big }: { title: string; hint: string; big: boolean }) {
  if (!big) return <>{title}</>;
  return (
    <span className="flex flex-col items-start leading-tight">
      <span>{title}</span>
      <span className="text-xs font-normal opacity-80">{hint}</span>
    </span>
  );
}

// Pulsanti di movimento coerenti con lo stato attuale della barca. La partenza chiede sempre conferma (chiude il contratto).
export function MovementButtons({
  contractId,
  presence,
  canArrive,
  departing,
  earlyDeparture = false,
  size,
}: {
  contractId: string;
  presence: "atteso" | "in_porto" | "fuori" | "partito";
  // false se l'arrivo è previsto in una data futura
  canArrive: boolean;
  // true se oggi è il giorno di partenza (o è già passato): la partenza diventa l'azione principale
  departing: boolean;
  // mostra anche "Partenza anticipata" quando la barca non è in scadenza
  earlyDeparture?: boolean;
  size?: "sm" | "lg";
}) {
  const icon = size === "lg" ? 20 : 16;
  const big = size === "lg";
  return (
    <div className="flex flex-wrap gap-2">
      {presence === "atteso" && canArrive && (
        <ActionButton action={registerMovement} fields={{ contractId, kind: "arrivo" }} variant="primary" size={size}>
          <ArrowDownToLine size={icon} aria-hidden="true" />
          <Label title="Registra arrivo" hint="la barca è al suo posto" big={big} />
        </ActionButton>
      )}
      {presence === "in_porto" && (
        <ActionButton action={registerMovement} fields={{ contractId, kind: "uscita" }} variant="secondary" size={size}>
          <Waves size={icon} aria-hidden="true" />
          <Label title="Uscita in mare" hint="poi torna al suo posto" big={big} />
        </ActionButton>
      )}
      {presence === "fuori" && (
        <ActionButton action={registerMovement} fields={{ contractId, kind: "rientro" }} variant="primary" size={size}>
          <Undo2 size={icon} aria-hidden="true" />
          <Label title="Registra rientro" hint="è tornata al suo posto" big={big} />
        </ActionButton>
      )}
      {(presence === "in_porto" || presence === "fuori") && (departing || earlyDeparture) && (
        <ActionButton
          action={registerMovement}
          fields={{ contractId, kind: "partenza" }}
          variant={departing ? "accent" : "danger"}
          size={size}
          confirm={
            departing
              ? "Registrare la partenza definitiva? La barca lascia il posto, il contratto si chiude e il posto torna libero. (Per un giro in mare usa «Uscita in mare».)"
              : "La barca lascia il posto prima della scadenza: il contratto verrà chiuso a oggi e il posto tornerà libero. Confermi?"
          }
        >
          <ArrowUpFromLine size={icon} aria-hidden="true" />
          <Label title={departing ? "Registra partenza" : "Partenza anticipata"} hint="lascia il posto, contratto chiuso" big={big} />
        </ActionButton>
      )}
    </div>
  );
}
