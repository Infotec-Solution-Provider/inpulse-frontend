"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import GoalAssignments from "@/lib/components/goal-assignments";
import { userGoalsEnabled } from "@/lib/services/user-goals.service";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import {
	Alert,
	Button,
	CircularProgress,
	Dialog,
	DialogContent,
	DialogTitle,
	IconButton,
	InputAdornment,
	MenuItem,
	Tab,
	Tabs,
	TextField,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import DeleteIcon from "@mui/icons-material/Delete";
import { toast } from "react-toastify";
import axios from "axios";
import { sanitizeErrorMessage } from "@in.pulse-crm/utils";
import { AuthContext } from "@/app/auth-context";
import financialService, {
	type FinancialGeneralGoal,
	type GoalsForMonth,
} from "@/lib/services/financial.service";
import { goalAmountHint, goalCountHint, parseGoalValue } from "@/lib/reports/commercial-goal-values";
import { useFinancialContext } from "./financial-context";

const MONTHS = [
	"Janeiro", "Fevereiro", "Março", "Abril",
	"Maio", "Junho", "Julho", "Agosto",
	"Setembro", "Outubro", "Novembro", "Dezembro",
];

export default function GoalsModal() {
	const { instance } = useParams<{ instance: string }>();
	const { goalsOpen, setGoalsOpen } = useFinancialContext();
	if (!userGoalsEnabled(instance)) return <LegacyGoalsModal />;
	return (
		<Dialog open={goalsOpen} onClose={() => setGoalsOpen(false)}>
			<DialogTitle>Metas de usuários e equipes</DialogTitle>
			<DialogContent>
				<Button component={Link} href={`/${instance}/users/goals`} onClick={() => setGoalsOpen(false)}>
					Abrir cadastro de metas
				</Button>
			</DialogContent>
		</Dialog>
	);
}

function LegacyGoalsModal() {
	const { token, user } = useContext(AuthContext);
	const { instance } = useParams<{ instance: string }>();
	const { goalsOpen, setGoalsOpen, loadDashboard } = useFinancialContext();

	const [tab, setTab] = useState(0);
	const [goalsLoading, setGoalsLoading] = useState(false);
	const [goalsFailed, setGoalsFailed] = useState(false);
	const savingGoal = useRef(false);
	const [saving, setSaving] = useState(false);

	// Shared date selectors
	const [year, setYear] = useState(new Date().getFullYear());
	const [month, setMonth] = useState(new Date().getMonth() + 1);

	// General goal form
	const [generalGoal, setGeneralGoal] = useState<FinancialGeneralGoal | null>(null);
	const [targetRevenue, setTargetRevenue] = useState("");
	const [targetSalesCount, setTargetSalesCount] = useState("");
	const [targetAvgTicket, setTargetAvgTicket] = useState("");

	const loadGoals = useCallback(async (signal?: AbortSignal) => {
		if (!token) return;
		setGoalsLoading(true);
		setGoalsFailed(false);
		try {
			const res: GoalsForMonth = await financialService.getGoals(token, year, month);
			if (!signal?.aborted) setGeneralGoal(res.general);
		} catch (err) {
			if (!signal?.aborted) setGoalsFailed(true);
		} finally {
			if (!signal?.aborted) setGoalsLoading(false);
		}
	}, [token, year, month]);

	useEffect(() => {
		if (!goalsOpen || user?.NIVEL !== "ADMIN") return;
		const request = new AbortController();
		setGeneralGoal(null);
		setTargetRevenue("");
		setTargetSalesCount("");
		setTargetAvgTicket("");
		void loadGoals(request.signal);
		return () => request.abort();
	}, [goalsOpen, loadGoals, user?.NIVEL]);

	async function handleUpsertGeneral() {
		if (!token || savingGoal.current || goalsLoading || goalsFailed) return;
		const revenue = parseGoalValue(targetRevenue);
		const count = parseGoalValue(targetSalesCount, true);
		const ticket = parseGoalValue(targetAvgTicket);
		if (revenue === undefined || count === undefined || ticket === undefined) {
			toast.error("Revise os valores da meta antes de salvar.");
			return;
		}
		savingGoal.current = true;
		setSaving(true);
		try {
			await financialService.upsertGeneralGoal(token, {
				year,
				month,
				expectedUpdatedAt: generalGoal?.updatedAt ?? null,
				targetRevenue: revenue ?? generalGoal?.targetRevenue ?? undefined,
				targetSalesCount: count ?? generalGoal?.targetSalesCount ?? undefined,
				targetAvgTicket: ticket ?? generalGoal?.targetAvgTicket ?? undefined,
			});
			toast.success("Meta geral salva!");
			setTargetRevenue("");
			setTargetSalesCount("");
			setTargetAvgTicket("");
			await loadGoals();
			void loadDashboard();
		} catch (err) {
			toast.error(sanitizeErrorMessage(err) ?? "Não foi possível salvar a meta.");
			if (axios.isAxiosError(err) && err.response?.status === 409) {
				setTargetRevenue("");
				setTargetSalesCount("");
				setTargetAvgTicket("");
				await loadGoals();
			}
		} finally {
			savingGoal.current = false;
			setSaving(false);
		}
	}

	async function handleDeleteGeneral(id: number) {
		if (!token) return;
		try {
			await financialService.deleteGeneralGoal(token, id);
			toast.success("Meta removida");
			await loadGoals();
			void loadDashboard();
		} catch (err) {
			toast.error(sanitizeErrorMessage(err));
		}
	}

	const currentYear = new Date().getFullYear();
	const yearOptions = [currentYear - 1, currentYear, currentYear + 1];

	return (
		<Dialog open={goalsOpen} onClose={() => setGoalsOpen(false)} maxWidth="md" fullWidth>
			<DialogTitle className="flex items-center justify-between">
				<span className="text-base font-semibold">Gerenciar Metas</span>
				<IconButton size="small" onClick={() => setGoalsOpen(false)}>
					<CloseIcon fontSize="small" />
				</IconButton>
			</DialogTitle>

			<DialogContent className="!pt-0">
				{user?.NIVEL !== "ADMIN" ? <Alert severity="warning">Cadastro restrito a supervisores administradores.</Alert> : <>
				<Tabs value={tab} onChange={(_, v) => setTab(v as number)} className="mb-4 border-b border-slate-200 dark:border-slate-700">
					<Tab label="Meta Geral" />
					<Tab label="Atribuir a participantes" />
				</Tabs>

				{/* Shared year/month row */}
				{tab === 0 && <div className="mb-4 flex gap-3">
					<TextField
						select
						label="Ano"
						disabled={saving}
						size="small"
						value={year}
						onChange={(e) => setYear(parseInt(e.target.value))}
						className="w-28"
					>
						{yearOptions.map((y) => (
							<MenuItem key={y} value={y}>{y}</MenuItem>
						))}
					</TextField>
					<TextField
						select
						label="Mês"
						disabled={saving}
						size="small"
						value={month}
						onChange={(e) => setMonth(parseInt(e.target.value))}
						className="w-36"
					>
						{MONTHS.map((m, i) => (
							<MenuItem key={i + 1} value={i + 1}>{m}</MenuItem>
						))}
					</TextField>
				</div>}

				{tab === 0 && (
					<div className="flex flex-col gap-4">
						{goalsFailed && (
							<Alert severity="error" action={<Button onClick={() => void loadGoals()}>Tentar novamente</Button>}>
								Não foi possível carregar a meta atual.
							</Alert>
						)}
						<div className="flex flex-col gap-3 sm:flex-row">
							<TextField
								label="Meta de Faturamento (R$)"
								size="small"
								fullWidth
								inputProps={{ inputMode: "decimal" }}
								error={parseGoalValue(targetRevenue) === undefined}
								helperText={goalAmountHint}
								value={targetRevenue}
								onChange={(e) => setTargetRevenue(e.target.value)}
								InputProps={{
									startAdornment: <InputAdornment position="start">R$</InputAdornment>,
								}}
							/>
							<TextField
								label="Meta de Vendas"
								size="small"
								fullWidth
								inputProps={{ inputMode: "numeric" }}
								error={parseGoalValue(targetSalesCount, true) === undefined}
								helperText={goalCountHint}
								value={targetSalesCount}
								onChange={(e) => setTargetSalesCount(e.target.value)}
							/>
							<TextField
								label="Ticket Médio Alvo (R$)"
								size="small"
								fullWidth
								inputProps={{ inputMode: "decimal" }}
								error={parseGoalValue(targetAvgTicket) === undefined}
								helperText={goalAmountHint}
								value={targetAvgTicket}
								onChange={(e) => setTargetAvgTicket(e.target.value)}
								InputProps={{
									startAdornment: <InputAdornment position="start">R$</InputAdornment>,
								}}
							/>
						</div>

						<Button
							variant="contained"
							size="small"
							disabled={saving || goalsLoading || goalsFailed || (!targetRevenue && !targetSalesCount && !targetAvgTicket)}
							onClick={handleUpsertGeneral}
							startIcon={saving ? <CircularProgress size={14} /> : undefined}
						>
							Salvar Meta
						</Button>

						{generalGoal && (
							<div className="mt-2">
								<p className="mb-2 text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
									Meta cadastrada
								</p>
								<div className="mb-2 flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-700/30">
									<div className="flex flex-col gap-0.5">
										<span className="font-medium text-slate-700 dark:text-slate-300">
											{MONTHS[generalGoal.month - 1]!} {generalGoal.year}
										</span>
										<span className="text-xs text-slate-500 dark:text-slate-400">
											{generalGoal.targetRevenue != null && `Fat.: R$ ${generalGoal.targetRevenue.toFixed(2)}`}
											{generalGoal.targetSalesCount != null && ` · Vendas: ${generalGoal.targetSalesCount}`}
											{generalGoal.targetAvgTicket != null && ` · Ticket: R$ ${generalGoal.targetAvgTicket.toFixed(2)}`}
										</span>
									</div>
									<IconButton size="small" color="error" onClick={() => handleDeleteGeneral(generalGoal.id)}>
										<DeleteIcon fontSize="small" />
									</IconButton>
								</div>
							</div>
						)}
					</div>
				)}

				{tab === 1 && token && <GoalAssignments key={`${instance}:${token}`} token={token} instance={instance} onSaved={() => { void loadDashboard(); }} />}

			</>}
			</DialogContent>
		</Dialog>
	);
}
