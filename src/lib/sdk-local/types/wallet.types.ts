export interface WalletRule { sectorId: number | null; role: string | null }
export interface WalletDefinition { name: string; userIds: number[]; rules: WalletRule[] }
export interface WalletChoices {
  users: { id: number; name: string }[];
  sectors: { id: number; name: string }[];
  roles: string[];
}
export interface WalletMember { id: number; name: string; manual: boolean; matchedRules: number[] }
export interface Wallet {
    id: number,
    instance: string,
    name: string,
    userIds: number[],
    memberCount?: number,
    rules?: WalletRule[],
    version?: string
}
