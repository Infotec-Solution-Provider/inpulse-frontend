import { useSyncExternalStore } from "react";
import type { DialingParameters, WebrtcSettingsDTO } from "../../src/lib/services/users.service";
type Listener = (...args: any[]) => void; // Test transport mimics the event emitter used by JsSIP.
class Emitter {
  listeners = new Map<string, Listener[]>();
  on(name: string, callback: Listener) { this.listeners.set(name, [...(this.listeners.get(name) || []), callback]); }
  emit(name: string, data?: unknown) { for (const callback of this.listeners.get(name) || []) callback(data); }
}
let authenticated = true;
const authListeners = new Set<() => void>();
const query = new URLSearchParams(location.search);
export const harness = {
  // Shape saved before the gateway existed (no mode/pbxAddress), so the form's normalization is exercised.
  settings: { enabled: false, websocketUrl: "", domain: "", iceServers: [] } as unknown as WebrtcSettingsDTO,
  settingsSaveCount: 0,
  settingsLoadError: new URLSearchParams(location.search).has("settings-load-error"),
  settingsSaveError: false,
  dialingParameters: { localDdd: "51", carrier: null, intervalSeconds: 5 } as DialingParameters,
  gatewayAvailable: new URLSearchParams(location.search).has("gateway"),
  runtimeEnabled: new URLSearchParams(location.search).has("runtime"),
  dialerEnabled: !query.has("dialer-off"),
  webrtcConfigReads: 0, uaStarts: 0,
  autoConnect: query.has("auto-connect"),
  nextDelay: query.has("next-now") ? 0 : 5,
  nextChanged: query.has("next-changed"),
  nextEmpty: query.has("next-empty"),
  emptyQueuePreview: query.has("empty-queue-preview"),
  queueOrderingUnavailable: query.has("queue-ordering-unavailable"),
  queueCandidate: { CODIGO: 44, FONE1: "5133334455" } as null | { CODIGO: number; FONE1?: string | null },
  personalSchedules: [] as { CODIGO: number; FONE1?: string | null }[],
  queueReservation: null as null | {
    reservationId: string; schedule: { CODIGO: number }; resumed: boolean; branch: string;
    number: string | null; dialedNumber: string | null;
    delaySeconds?: number; minimumConversationSeconds?: number; releaseDelaySeconds?: number;
    dialingProblem?: string;
  },
  reservationRequests: [] as Record<string, unknown>[],
  legacyCall: null as null | { callId: string; scheduleId: number; state: string },
  legacyStartRequests: [] as Record<string, unknown>[],
  runtimeCapabilities: query.has("all-channels") ? {
    scope: query.has("mixed-capability") ? "telephony" : "all_channels",
    requestedScope: "all_channels", scopeReady: !query.has("mixed-capability"),
    policyRevision: "a".repeat(64), afterAttendanceScope: "telephony_schedule",
    channels: {telephony: {supported: true, enforced: true}, whatsapp: {supported: true, enforced: !query.has("mixed-capability"), reason: query.has("mixed-capability") ? "unavailable" : null}},
  } as Record<string, any> : null,
  runtimeState: {state:"available",version:1,activeCallId:null as string|null,reasonId:null as number|null,startedAt:null as string|null},
  runtimeCalls: [] as Array<Record<string,any>>, runtimeEvents: [] as Record<string,unknown>[], transfers: [] as string[],
  calls: [] as string[], reports: [] as string[], session: null as Session | null, media: null as MediaStream | null,
  logout() { authenticated = false; authListeners.forEach(callback => callback()); },
};
export function useAuthContext() {
  const active = useSyncExternalStore(callback => { authListeners.add(callback); return () => { authListeners.delete(callback); }; }, () => authenticated);
  return { token: active ? "test.eyJzaWQiOiJmaXh0dXJlIn0.test" : null, instance: "tenant-a", user: { CODIGO: 7, NIVEL: "ADMIN" },
    status: active ? "authenticated" : "unauthenticated", impersonating: query.has("impersonating") };
}
export const useWhatsappContext = () => ({ parameters: { feature_telephony_dialer_enabled: harness.dialerEnabled ? "true" : "false" } });
export const usersService = {
  setAuth() {},
  async getAutomaticPhoneConnection() { return harness.autoConnect; },
  async getDialingPolicy() { return { available: true, delphiDialing: false, outsidePrefix: "", ninthDigit: false, autoConnect: false, autoNext: false }; },
  async getDialingParameters() { return structuredClone(harness.dialingParameters); },
  async saveDialingParameters(_token: string, parameters: DialingParameters, previous: DialingParameters) {
    if (JSON.stringify(previous) !== JSON.stringify(harness.dialingParameters)) throw new Error("Edição desatualizada");
    harness.dialingParameters = structuredClone(parameters);
    return structuredClone(harness.dialingParameters);
  },
  async getWebrtcSettings() {
    if (harness.settingsLoadError) throw new Error("test read failure");
    return { ...structuredClone(harness.settings), gatewayAvailable: harness.gatewayAvailable };
  },
  async saveWebrtcSettings(settings: WebrtcSettingsDTO) {
    harness.settingsSaveCount++;
    if (harness.settingsSaveError) throw new Error("test ambiguous write failure");
    harness.settings = structuredClone(settings);
    return { ...structuredClone(settings), gatewayAvailable: harness.gatewayAvailable };
  },
  async getTelephonyTransferOptions(){return [{key:"operator:8",name:"Ana",extension:"102",source:"operator"},{key:"directory:1",name:"Recepção",extension:"0200",source:"directory"}];},
  async getWebrtcConfig() { harness.webrtcConfigReads++; return { allowAutoAnswer: harness.runtimeEnabled, websocketUrl: "wss://pbx.example.test/ws", domain: "pbx.example.test", extension: "101", uri: "sip:101@pbx.example.test", authorizationUser: "101", password: "test-only", iceServers: [] }; },
};
export const customersService = { setAuth() {}, async startTelephonyScheduleCall() { return { callId: "test-crm-id" }; }, async reportTelephonyCall(_id: number, _call: string, state: string) { harness.reports.push(state); } };
class Session extends Emitter {
  direction = "outgoing"; remote_identity = { uri: { user: "102" } }; ended = false;
  connection = Object.assign(new EventTarget(), { getReceivers: () => [], connectionState: "new" });
  isEnded() { return this.ended; }
  terminate() { this.ended = true; this.emit("ended"); }
  mute() { harness.media?.getAudioTracks().forEach(track => { track.enabled = false; }); }
  unmute() { harness.media?.getAudioTracks().forEach(track => { track.enabled = true; }); }
  hold(_options: unknown, done: () => void) { setTimeout(done, 25); return true; }
  unhold(_options: unknown, done: () => void) { setTimeout(done, 25); return true; }
  refer(target:string,options:{eventHandlers:Record<string,()=>void>}){harness.transfers.push(target);setTimeout(()=>options.eventHandlers.accepted(),25);}
  sendDTMF() {} answer() { this.emit("confirmed"); }
}
export class UA extends Emitter {
  registered = false;
  start() { harness.uaStarts++; this.registered = true; this.emit("registered"); }
  stop() { this.registered = false; }
  isRegistered() { return this.registered; }
  call(target: string, options: { mediaStream: MediaStream }) {
    harness.calls.push(target); harness.media = options.mediaStream;
    harness.session = new Session(); this.emit("newRTCSession", { originator: "local", session: harness.session });
    harness.session.emit("sending");
    return harness.session;
  }
}
export class WebSocketInterface {}
export const debug = { disable() {} };
declare global { interface Window { phoneHarness: typeof harness } }
window.phoneHarness = harness;

// In-process HTTP double: exercise the actual durable runtime client without a CRM or SIP server.
const originalFetch=window.fetch.bind(window);
window.fetch=async(input:RequestInfo|URL,init?:RequestInit)=>{
 const target=typeof input==="string"?input:input instanceof URL?input.href:input.url;
 if(!target.startsWith("http://runtime.fixture") || target.startsWith("http://runtime.fixture/api/telephony/recordings/conversation/"))return originalFetch(input,init);
 const path=new URL(target).pathname.replace(/^\/api/,""),method=init?.method||"GET",body=init?.body?JSON.parse(String(init.body)):{};
 const reply=(data:unknown)=>new Response(JSON.stringify({data}),{status:200,headers:{"Content-Type":"application/json"}});
 const status=()=>({enabled:harness.runtimeEnabled,...harness.runtimeState,...harness.runtimeCapabilities,reason:harness.runtimeState.reasonId===1?"Café":harness.runtimeState.reasonId===2?"Reunião":null,allowChangeReason:true,reasons:[{id:1,name:"Café",maxSeconds:60,productive:"NAO"},{id:2,name:"Reunião",maxSeconds:0,productive:"SIM"}],serverNow:new Date().toISOString(),pbx:{status:"unknown"}});
 if(path==="/telephony/operator-state")return reply(status());
 if(path==="/telephony/operator-state/actions"){
  if(body.kind==="now"){Object.assign(harness.runtimeState,{state:"paused",reasonId:body.reasonId,startedAt:new Date().toISOString()});}
  else if(body.kind==="after_attendance")harness.runtimeState.state="pending";
  else if(body.kind==="resume"||body.kind==="cancel_pending")harness.runtimeState.state="available";
  else if(body.kind==="change_reason")harness.runtimeState.reasonId=body.reasonId;
  harness.runtimeState.version++;return reply(status());
 }
 if(path==="/telephony/session")return reply({observed:true});
 if(path==="/telephony/next-dial")return reply(harness.nextEmpty ? null : {
  scheduleId: 44, number: "5133334455", dialedNumber: "033334455", delaySeconds: harness.nextDelay,
  schedule: { CODIGO: 44 },
 });
 if(path==="/telephony/queue/reservation")return reply(harness.queueReservation
  ? {...harness.queueReservation,resumed:true} : null);
 if(path==="/telephony/queue/preview"){
  if(harness.queueOrderingUnavailable)return new Response(JSON.stringify({
   code:"TELEPHONY_QUEUE_ORDER_UNAVAILABLE",message:"Confira a ordenação da fila antes de ligar.",
  }),{status:409});
  const schedule=harness.emptyQueuePreview ? null : harness.queueCandidate;
  const digits=schedule?.FONE1?.replace(/\D/g,"") ?? "";
  const number=/^\d{10,12}$/.test(digits) ? digits : null;
  return reply(schedule ? {schedule,scheduleId:schedule.CODIGO,number,dialedNumber:number} : null);
 }
 if(path==="/telephony/queue/reservations" && method==="POST"){
  harness.reservationRequests.push(body);
  if(harness.queueReservation)return reply({...harness.queueReservation,resumed:true});
  const candidate=body.mode==="schedule" ? harness.personalSchedules.find(item=>item.CODIGO===body.scheduleId) : harness.queueCandidate;
  if(!candidate || (body.mode==="automatic" && harness.nextEmpty))return reply(null);
  const digits=candidate.FONE1?.replace(/\D/g,"") ?? "";
  const number=/^\d{10,12}$/.test(digits) ? digits : null;
  harness.queueReservation={reservationId:"reservation-" + candidate.CODIGO,
   schedule:candidate,resumed:false,branch:body.mode==="schedule" ? "agenda" : "scheduled",number,
   dialedNumber:query.has("invalid-dialing-target") ? null : body.mode==="automatic" && number ? "033334455" : number,
   ...(query.has("invalid-dialing-target") ? { dialingProblem: "Confira o DDD do telefone reservado." } : {}),
   delaySeconds:body.mode==="automatic" ? harness.nextDelay : query.has("manual-delay") ? 2 : 0,
   minimumConversationSeconds:query.has("release-timers") ? 4 : 0,
   releaseDelaySeconds:query.has("release-timers") ? 1 : 0};
  return reply(harness.queueReservation);
 }
 if(path==="/telephony/metrics")return reply({serverNow:new Date().toISOString(),crmDay:"2026-11-13",conversationSeconds:125,attempts:harness.runtimeCalls.length,pauseSeconds:60,productivePauseSeconds:0,connectedSeconds:7200,contacts:3,closedOrders:1,closedOrderValue:"125.50",productivityPercent:12,quotesToClose:2,scheduledCustomers:4,overdueSchedules:1,expectedSeconds:180,expectedSource:"campaign",minimumConversationSeconds:10,incompleteCalls:0,visibility:{orders:true,productivity:true},availability:{}});
 if(path==="/telephony/calls"&&method==="POST"){
  if(body.automaticNext && harness.nextChanged)return new Response(JSON.stringify({
    code:"DIAL_NEXT_CHANGED", outcome:"NOT_COMMITTED", message:"A próxima ligação mudou.",
  }), {status:409});
  const created=!harness.runtimeCalls.some(call=>call.callId===body.callId);
  if(!harness.runtimeCalls.some(call=>call.callId===body.callId))harness.runtimeCalls.push({...body,operatorId:7,state:"prepared",preparedAt:new Date().toISOString(),sentAt:null,answeredAt:null,endedAt:null,rating:null,comment:"",reviewVersion:0,cursor:"1"});
  harness.runtimeState.activeCallId=body.callId;return reply({callId:body.callId,created,...(body.automaticNext?{dialedNumber:"033334455"}:{})});
 }
 if(path.endsWith("/events")){
  harness.runtimeEvents.push(body);const call=harness.runtimeCalls.find(call=>call.callId===body.callId);
  if(call){call.state=body.type;if(body.type==="sent")call.sentAt=body.occurredAt;if(body.type==="answered")call.answeredAt=body.occurredAt;if(["ended","failed","transferred","rejected"].includes(body.type)){call.endedAt=body.occurredAt;harness.runtimeState.activeCallId=null;}}
  return reply({applied:true});
 }
 if(path.endsWith("/quality")){const call=harness.runtimeCalls.find(call=>path.includes(call.callId));if(call){call.rating=body.rating;call.comment=body.comment;call.reviewVersion++;}return reply({version:call?.reviewVersion||1});}
 if(path==="/telephony/calls")return reply({calls:harness.runtimeCalls});
 if(path.startsWith("/telephony/calls/"))return reply({calls:harness.runtimeCalls.filter(call=>path.endsWith(call.callId))});
 if(path.endsWith("/call/start")){
  if(!body.reservationId)return reply({callId:"test-crm-id"});
  harness.legacyStartRequests.push(body);
  harness.legacyCall={callId:body.callId,scheduleId:Number(path.split("/").at(-3)),state:"dialing"};
  return reply({callId:body.callId,created:true,dialedNumber:body.automaticNext?.dialedNumber ?? body.dialedPhone});
 }
 if(path.endsWith("/call"))return reply(harness.legacyCall ?? {callId:null,state:"idle"});
 if(path.endsWith("/call/end")){
  harness.reports.push(body.state);
  const ending=harness.legacyCall;
  if(ending && ending.callId===body.callId) harness.legacyCall={...ending,state:body.state};
  return reply({});
 }
 return reply({});
};
