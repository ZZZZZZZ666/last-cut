#include "LastCutGame.h"
#include "Kismet/GameplayStatics.h"
#include "Engine/GameInstance.h"
#include "Engine/World.h"

namespace LC
{
	static const TCHAR* SlotName = TEXT("last-cut.scenario.v2");
	constexpr int64 REWARD = 10000;
	constexpr int32 CAP = 3;
	constexpr int64 REFILL = 20000;
	constexpr int64 SCALE = 1000;
	constexpr int64 GOAL = 220 * SCALE;
	constexpr int64 FINAL_GATE = 210 * SCALE;
	static const TCHAR* PHASES[] = {TEXT("新人福利"), TEXT("好友助力"), TEXT("冲刺提现"), TEXT("最后一步")};

	// Effort (whole units) to millionths of a percentage point. Each later step gains a little less.
	struct FCurvePoint { int64 Effort; int64 Pct; };
	static const FCurvePoint CURVE[] = {
		{0, 0}, {10, 14000000}, {20, 26000000}, {30, 36000000}, {50, 51000000}, {80, 72500000},
		{105, 89500000}, {120, 99000000}, {145, 99900000}, {175, 99990000}, {210, 99999000}, {220, 100000000}};

	struct FTarget { const TCHAR* Id; const TCHAR* Name; int32 Power; int32 Chance; };
	static const FTarget GROUPS[] = {
		{TEXT("family"), TEXT("相亲相爱一家人"), 6, 92}, {TEXT("work"), TEXT("打工人互助群"), 8, 48}, {TEXT("game"), TEXT("周末开黑群"), 7, 74}};
	static const FTarget CONTACTS[] = {
		{TEXT("qiao"), TEXT("小乔"), 17, 84}, {TEXT("lin"), TEXT("阿林"), 18, 65}, {TEXT("xu"), TEXT("老徐"), 19, 39}};

	struct FNeighbor { const TCHAR* Id; const TCHAR* Name; int32 Power; int32 Initial; int32 Direct; int32 Chat; int32 Gift; };
	static const FNeighbor NEIGHBORS[] = {
		{TEXT("aunt"), TEXT("王阿姨"), 5, 6, 100, 100, 100},
		{TEXT("chen"), TEXT("小陈"), 6, 1, 35, 76, 67},
		{TEXT("zhou"), TEXT("周叔"), 7, 0, 18, 42, 87}};

	struct FProduct { const TCHAR* Id; const TCHAR* Name; int64 Price; const TCHAR* Item; };
	static const FProduct PRODUCTS[] = {
		{TEXT("tea"), TEXT("冰红茶"), 690, TEXT("ticket")}, {TEXT("tissue"), TEXT("抽纸"), 990, TEXT("boost")}, {TEXT("cookies"), TEXT("曲奇饼"), 1290, TEXT("gift")}};

	static const TCHAR* ITEM_IDS[] = {TEXT("ticket"), TEXT("boost"), TEXT("gift")};
	constexpr int32 MAX_ORDER = 99;

	struct FUpgrade { const TCHAR* Id; const TCHAR* Name; const TCHAR* Desc; int32 Max; int64 Costs[5]; };
	static const FUpgrade UPGRADES[] = {
		{TEXT("spin"), TEXT("大号福袋"), TEXT("抽奖次数上限 +1"), 3, {3000, 6000, 12000}},
		{TEXT("refill"), TEXT("加速补签"), TEXT("抽奖恢复间隔 -4 秒"), 3, {2500, 5000, 10000}},
		{TEXT("network"), TEXT("群聊人脉"), TEXT("转发与邀新的回应率 +8%"), 4, {2000, 4000, 8000, 16000}},
		{TEXT("charm"), TEXT("好人缘"), TEXT("邻居愿意帮忙的机会 +6%"), 4, {2000, 4000, 8000, 16000}},
		{TEXT("power"), TEXT("金牌话术"), TEXT("每次助力的力度 +10%"), 5, {5000, 10000, 20000, 40000, 80000}},
		{TEXT("cashback"), TEXT("返现达人"), TEXT("每单返现 +¥1.00"), 5, {1500, 3000, 6000, 12000, 24000}},
		{TEXT("errand"), TEXT("跑腿熟手"), TEXT("跑腿报酬 +¥3.00，每天多跑 1 趟"), 3, {2500, 6000, 14000}},
		{TEXT("stake"), TEXT("便利店入股"), TEXT("每过一天，分红 +¥4.00"), 5, {8000, 16000, 32000, 64000, 128000}}};

	struct FQuest { const TCHAR* Id; const TCHAR* Text; int32 Goal; int64 Cash; const TCHAR* Item; };
	static const FQuest QUESTS[] = {
		{TEXT("draw"), TEXT("抽奖 3 次"), 3, 500, nullptr},
		{TEXT("visit"), TEXT("拜访 2 次邻居"), 2, 0, TEXT("ticket")},
		{TEXT("buy"), TEXT("下单 1 件商品"), 1, 400, nullptr},
		{TEXT("social"), TEXT("转发或邀新 2 次"), 2, 0, TEXT("boost")},
		{TEXT("errand"), TEXT("帮便利店跑腿 2 趟"), 2, 600, nullptr},
		{TEXT("gift"), TEXT("送出 1 份伴手礼"), 1, 500, nullptr}};
	static const TCHAR* STAT_IDS[] = {TEXT("draw"), TEXT("visit"), TEXT("buy"), TEXT("social"), TEXT("errand"), TEXT("gift")};
	static const TCHAR* ERRANDS[] = {
		TEXT("给 2 栋的刘奶奶送一袋大米"), TEXT("把一箱矿泉水搬到 5 楼"), TEXT("帮快递站把漏取的包裹送上门"),
		TEXT("给对面理发店送两箱纸巾"), TEXT("替李老板去批发市场取一箱酱油"), TEXT("给小区门卫室送一桶桶装水")};
	static const TCHAR* WHEEL_LABELS[] = {TEXT("福袋"), TEXT("金元宝"), TEXT("好彩头"), TEXT("幸运星")};
	static const TCHAR* CARD_LABELS[] = {TEXT("红桃"), TEXT("梅花"), TEXT("方片"), TEXT("黑桃")};
	static const int32 WHEEL_POWER[] = {7, 9, 11, 13};
	static const int32 CARD_POWER[] = {6, 8, 12, 15};

	static const FQuest* FindQuest(const FString& Id)
	{
		for (const FQuest& Q : QUESTS) if (Id == Q.Id) return &Q;
		return nullptr;
	}
	static const FUpgrade* FindUpgrade(const FString& Id)
	{
		for (const FUpgrade& U : UPGRADES) if (Id == U.Id) return &U;
		return nullptr;
	}
	static int32 NeighborIndex(const FString& Id)
	{
		for (int32 i = 0; i < UE_ARRAY_COUNT(NEIGHBORS); ++i) if (Id == NEIGHBORS[i].Id) return i;
		return INDEX_NONE;
	}
	static bool IsOutcome(const FString& V) { return V == TEXT("helped") || V == TEXT("declined") || V == TEXT("requestedGift"); }

	static int64 ProgressUnits(int64 Effort)
	{
		for (int32 i = 1; i < UE_ARRAY_COUNT(CURVE); ++i)
		{
			const int64 End = CURVE[i].Effort * SCALE, High = CURVE[i].Pct;
			if (Effort <= End)
			{
				const int64 Start = CURVE[i - 1].Effort * SCALE, Low = CURVE[i - 1].Pct;
				// Math.round in JS rounds halves up; values here are never negative.
				const int64 Value = Low + (int64)FMath::FloorToDouble((double)(High - Low) * (double)(Effort - Start) / (double)(End - Start) + 0.5);
				return Effort < End ? FMath::Min(Value, High - 1) : High;
			}
		}
		return 100000000;
	}
}

using namespace LC;

ULastCutGame* ULastCutGame::Get(const UObject* WorldContext)
{
	const UWorld* World = WorldContext ? WorldContext->GetWorld() : nullptr;
	const UGameInstance* GI = World ? World->GetGameInstance() : nullptr;
	return GI ? GI->GetSubsystem<ULastCutGame>() : nullptr;
}

int64 ULastCutGame::NowMs()
{
	const FDateTime Now = FDateTime::UtcNow();
	return Now.ToUnixTimestamp() * 1000 + Now.GetMillisecond();
}

FString ULastCutGame::Money(int64 Cents)
{
	return FString::Printf(TEXT("¥%.2f"), Cents / 100.0);
}

FString ULastCutGame::Pct(double Value)
{
	// Number(n.toFixed(6)) in the web UI: at most six decimals, no trailing zeros.
	FString S = FString::Printf(TEXT("%.6f"), Value);
	while (S.Contains(TEXT(".")) && (S.EndsWith(TEXT("0")) || S.EndsWith(TEXT(".")))) S.LeftChopInline(1);
	return S == TEXT("-0") ? TEXT("0") : S;
}

FString ULastCutGame::ItemName(const FString& Item)
{
	if (Item == TEXT("ticket")) return TEXT("加抽券");
	if (Item == TEXT("boost")) return TEXT("翻倍卡");
	if (Item == TEXT("gift")) return TEXT("拜访伴手礼");
	return Item;
}

FString ULastCutGame::CategoryName(const FString& Type)
{
	static const TMap<FString, FString> Names = {
		{TEXT("system"), TEXT("活动")}, {TEXT("wheel"), TEXT("转盘")}, {TEXT("card"), TEXT("抽卡")}, {TEXT("share"), TEXT("转发")},
		{TEXT("invite"), TEXT("邀新")}, {TEXT("visit"), TEXT("拜访")}, {TEXT("buy"), TEXT("购物")}, {TEXT("item"), TEXT("道具")},
		{TEXT("day"), TEXT("生活")}, {TEXT("claim"), TEXT("到账")}, {TEXT("goal"), TEXT("达标")}, {TEXT("round"), TEXT("开局")},
		{TEXT("upgrade"), TEXT("升级")}, {TEXT("errand"), TEXT("跑腿")}, {TEXT("quest"), TEXT("任务")}, {TEXT("dividend"), TEXT("分红")}};
	const FString* Found = Names.Find(Type);
	return Found ? *Found : TEXT("动态");
}

void ULastCutGame::Initialize(FSubsystemCollectionBase& Collection)
{
	Super::Initialize(Collection);
	Rng.Initialize((int32)(NowMs() & 0x7fffffff));
	State = Fresh(1, NowMs());
	Load();
	TickHandle = FTSTicker::GetCoreTicker().AddTicker(FTickerDelegate::CreateUObject(this, &ULastCutGame::Tick), 1.f);
}

void ULastCutGame::Deinitialize()
{
	FTSTicker::GetCoreTicker().RemoveTicker(TickHandle);
	Super::Deinitialize();
}

bool ULastCutGame::Tick(float)
{
	const int64 Now = NowMs();
	Recharge(Now);
	Broadcast(Now);
	return true;
}

void ULastCutGame::Broadcast(int64 Now)
{
	if (OnChanged.IsBound()) OnChanged.Broadcast(Snapshot(Now));
}

TArray<FLCQuestSlot> ULastCutGame::MakeQuests()
{
	TArray<FString> Pool;
	for (const FQuest& Q : QUESTS) Pool.Add(Q.Id);
	TArray<FLCQuestSlot> Picked;
	while (Picked.Num() < 3)
	{
		const int32 I = RandomInt(Pool.Num());
		FLCQuestSlot Slot;
		Slot.Id = Pool[I];
		Pool.RemoveAt(I);
		Picked.Add(Slot);
	}
	return Picked;
}

FLCState ULastCutGame::Fresh(int32 Round, int64 Now)
{
	FLCState S;
	for (const FUpgrade& U : UPGRADES) S.Upgrades.Add(U.Id, 0);
	for (const TCHAR* K : STAT_IDS) S.Stats.Add(K, 0);
	S.Quests = MakeQuests();
	S.Round = Round;
	S.Spins = CAP;
	for (const TCHAR* Id : ITEM_IDS) S.Inventory.Add(Id, 0);
	for (const FNeighbor& N : NEIGHBORS) S.Familiarity.Add(N.Id, N.Initial);
	S.Log.Add({TEXT("system"), TEXT("百元红包活动开始，3 次免费抽奖已放进手机。"), Now});
	return S;
}

int32 ULastCutGame::Lvl(const FString& Id, const FLCState& S) const
{
	const int32* L = S.Upgrades.Find(Id);
	return L ? *L : 0;
}
int32 ULastCutGame::Lvl(const FString& Id) const { return Lvl(Id, State); }
int32 ULastCutGame::SpinCap(const FLCState& S) const { return CAP + Lvl(TEXT("spin"), S); }
int32 ULastCutGame::SpinCap() const { return SpinCap(State); }
int64 ULastCutGame::RefillMs() const { return REFILL - 4000 * Lvl(TEXT("refill")); }
int32 ULastCutGame::ErrandCap() const { return 3 + Lvl(TEXT("errand")); }

bool ULastCutGame::Valid(const FLCState& S) const
{
	if (S.Version != 5) return false;
	for (const FUpgrade& U : UPGRADES)
	{
		const int32* L = S.Upgrades.Find(U.Id);
		if (!L || *L < 0 || *L > U.Max) return false;
	}
	if (S.Errands < 0) return false;
	for (const TCHAR* K : STAT_IDS) { const int32* V = S.Stats.Find(K); if (!V || *V < 0) return false; }
	for (const FLCQuestSlot& Q : S.Quests) if (!FindQuest(Q.Id)) return false;
	if (S.Round < 1 || S.Day < 1 || S.DayActions < 0 || S.Wallet < 0 || S.CashbackTotal < 0 || S.Orders < 0 || S.Effort < 0 ||
		S.Spins < 0 || S.NextSpinAt < 0 || S.Draws < 0 || S.Actions < 0) return false;
	if (S.Effort > GOAL || S.Spins > SpinCap(S)) return false;
	if (S.bPaid && S.Effort != GOAL) return false;
	for (const TCHAR* Id : ITEM_IDS) { const int32* V = S.Inventory.Find(Id); if (!V || *V < 0) return false; }
	for (const FNeighbor& N : NEIGHBORS) { const int32* V = S.Familiarity.Find(N.Id); if (!V || *V < 0) return false; }
	for (const auto& P : S.Outcomes) if (!IsOutcome(P.Value)) return false;
	for (const auto& P : S.ReturnVisits) if (!S.Neighbors.Contains(P.Key) || !IsOutcome(P.Value)) return false;
	return true;
}

void ULastCutGame::Load()
{
	if (UGameplayStatics::DoesSaveGameExist(SlotName, 0))
	{
		SaveObject = Cast<ULastCutSaveGame>(UGameplayStatics::LoadGameFromSlot(SlotName, 0));
	}
	if (!SaveObject)
	{
		SaveObject = Cast<ULastCutSaveGame>(UGameplayStatics::CreateSaveGameObject(ULastCutSaveGame::StaticClass()));
		SaveObject->State = State;
		Save();
		return;
	}
	if (Valid(SaveObject->State)) State = SaveObject->State;
}

void ULastCutGame::Save()
{
	if (!SaveObject) return;
	SaveObject->State = State;
	bStorageOK = UGameplayStatics::SaveGameToSlot(SaveObject, SlotName, 0);
}

void ULastCutGame::SaveSettings() { Save(); }

void ULastCutGame::Note(const FString& Type, const FString& Text, int64 Now)
{
	State.Log.Insert({Type, Text, Now}, 0);
	if (State.Log.Num() > 120) State.Log.SetNum(120);
}

int32 ULastCutGame::Phase() const
{
	if (State.Effort >= FINAL_GATE) return 3;
	if (State.Effort >= 120 * SCALE) return 2;
	return State.Effort >= 30 * SCALE ? 1 : 0;
}

void ULastCutGame::Recharge(int64 Now)
{
	if (!State.NextSpinAt || Now < State.NextSpinAt) return;
	const int64 Gained = (Now - State.NextSpinAt) / RefillMs() + 1;
	State.Spins = (int32)FMath::Min<int64>(SpinCap(), State.Spins + Gained);
	State.NextSpinAt = State.Spins >= SpinCap() ? 0 : State.NextSpinAt + Gained * RefillMs();
}

FLCNeighborView ULastCutGame::NeighborView(int32 Index, bool bOpen) const
{
	const FNeighbor& Who = NEIGHBORS[Index];
	const FString Id = Who.Id;
	const int32 Level = State.Familiarity.FindRef(Id);
	const FString* AuntOutcome = State.Outcomes.Find(TEXT("aunt"));
	const FString* AuntReturn = State.ReturnVisits.Find(TEXT("aunt"));
	const bool bReferred = Id != TEXT("aunt") && State.Neighbors.Contains(TEXT("aunt")) &&
		((AuntOutcome && *AuntOutcome == TEXT("helped")) || (AuntReturn && *AuntReturn == TEXT("helped")));
	const int32 Bonus = (Level - Who.Initial) * 6 + (bReferred ? 20 : 0) + 6 * Lvl(TEXT("charm"));

	FLCNeighborView V;
	V.Id = Id;
	V.Name = Who.Name;
	V.ChanceDirect = FMath::Min(100, Who.Direct + Bonus);
	V.ChanceChat = FMath::Min(100, Who.Chat + Bonus);
	V.ChanceGift = FMath::Min(100, Who.Gift + Bonus);
	V.bUsed = State.Neighbors.Contains(Id);
	V.bGiftReturnUsed = State.ReturnVisits.Contains(Id);
	if (V.bUsed)
	{
		const FString* R = State.ReturnVisits.Find(Id);
		const FString* O = State.Outcomes.Find(Id);
		V.FirstOutcome = R ? *R : O ? *O : FString();
	}
	V.bPendingGift = !V.bGiftReturnUsed && V.FirstOutcome == TEXT("requestedGift");
	V.bGiftReturnAvailable = bOpen && V.bUsed && !V.bGiftReturnUsed;
	const int32 HistoryBonus = V.FirstOutcome == TEXT("helped") ? 6 : V.FirstOutcome == TEXT("declined") ? -8 : 0;
	V.GiftReturnChance = V.bPendingGift ? 100 : FMath::Min(95, Who.Gift - 15 + Bonus + HistoryBonus);
	if (V.bUsed) V.ChanceGift = V.GiftReturnChance;
	V.bAvailable = bOpen && (!V.bUsed || V.bGiftReturnAvailable);
	V.bReferred = bReferred;
	V.FamiliarityLabel = Level >= 6 ? TEXT("老熟人") : Level >= 3 ? TEXT("熟人") : Level >= 1 ? TEXT("点头之交") : TEXT("初识");
	const FString* Last = State.Outcomes.Find(Id);
	V.LastOutcome = Last ? *Last : FString();
	return V;
}

FLCView ULastCutGame::Snapshot(int64 Now)
{
	const bool bOpen = State.Effort < GOAL;
	FLCView V;
	V.Wallet = State.Wallet;
	V.CashbackTotal = State.CashbackTotal;
	V.Reward = REWARD;
	V.RewardTotal = (State.Round - 1 + (State.bPaid ? 1 : 0)) * REWARD;
	V.Progress = ProgressUnits(State.Effort) / 1e6;
	V.Phase = Phase();
	V.PhaseName = PHASES[V.Phase];
	V.bReady = !bOpen && !State.bPaid;
	V.bPaid = State.bPaid;
	V.Round = State.Round;
	V.Day = State.Day;
	V.Spins = State.Spins;
	V.SpinWait = (int32)FMath::Max<int64>(0, (int64)FMath::CeilToDouble((State.NextSpinAt - Now) / 1000.0));
	V.bCanNextDay = bOpen && State.DayActions > 0;
	V.Actions = State.Actions;
	V.Orders = State.Orders;
	V.Draws = State.Draws;
	V.Inventory = State.Inventory;
	V.bBoostArmed = State.bBoostArmed;
	V.bGiftArmed = State.bGiftArmed;
	auto Targets = [&](const FTarget* Options, int32 Num, const TArray<FString>& Used, const TArray<FString>& Failed, TArray<FLCTargetView>& Out)
	{
		for (int32 i = 0; i < Num; ++i)
		{
			FLCTargetView T;
			T.Id = Options[i].Id;
			T.Name = Options[i].Name;
			T.Chance = FMath::Min(98, Options[i].Chance + 8 * Lvl(TEXT("network")));
			T.bUsed = Used.Contains(T.Id);
			T.bAttempted = Failed.Contains(T.Id);
			T.bAvailable = bOpen && !T.bUsed && !T.bAttempted;
			Out.Add(T);
		}
	};
	Targets(GROUPS, UE_ARRAY_COUNT(GROUPS), State.Groups, State.FailedGroups, V.Groups);
	Targets(CONTACTS, UE_ARRAY_COUNT(CONTACTS), State.Contacts, State.FailedContacts, V.Contacts);
	for (int32 i = 0; i < UE_ARRAY_COUNT(NEIGHBORS); ++i) V.Neighbors.Add(NeighborView(i, bOpen));
	for (const FProduct& P : PRODUCTS) V.Products.Add({P.Id, P.Name, P.Price, P.Item});
	V.Log = State.Log;
	V.bStorageOK = bStorageOK;
	V.SpinCap = SpinCap();
	V.RefillSec = (int32)(RefillMs() / 1000);
	V.DayActions = State.DayActions;
	V.CashbackMin = 200 + 100 * Lvl(TEXT("cashback"));
	V.CashbackMax = 300 + 100 * Lvl(TEXT("cashback"));
	V.ErrandCap = ErrandCap();
	V.ErrandsLeft = FMath::Max(0, ErrandCap() - State.Errands);
	V.ErrandPayMin = 800 + 300 * Lvl(TEXT("errand"));
	V.ErrandPayMax = 1000 + 300 * Lvl(TEXT("errand"));
	V.StakeIncome = 400 * Lvl(TEXT("stake"));
	V.PowerBonus = 10 * Lvl(TEXT("power"));
	for (const FUpgrade& U : UPGRADES)
	{
		FLCUpgradeView Up;
		Up.Id = U.Id; Up.Name = U.Name; Up.Desc = U.Desc; Up.Max = U.Max; Up.Level = Lvl(U.Id);
		Up.Cost = Up.Level < U.Max ? U.Costs[Up.Level] : -1;
		V.Upgrades.Add(Up);
	}
	for (int32 i = 0; i < State.Quests.Num(); ++i)
	{
		const FQuest* D = FindQuest(State.Quests[i].Id);
		if (!D) continue;
		const int32 Stat = State.Stats.FindRef(D->Id);
		FLCQuestView Q;
		Q.Index = i; Q.Id = D->Id; Q.Text = D->Text; Q.Goal = D->Goal;
		Q.Progress = FMath::Min(D->Goal, Stat);
		Q.bClaimed = State.Quests[i].bClaimed;
		Q.bDone = Stat >= D->Goal;
		Q.Reward = D->Cash ? Money(D->Cash) : ItemName(D->Item) + TEXT(" ×1");
		V.Quests.Add(Q);
	}
	return V;
}

FLCView ULastCutGame::GetView()
{
	const int64 Now = NowMs();
	Recharge(Now);
	return Snapshot(Now);
}

FLCResult ULastCutGame::Fail(const FString& Text)
{
	FLCResult R;
	R.bOk = false;
	R.Text = Text;
	return R;
}

FLCResult ULastCutGame::Success(const FString& Type, const FString& Text, int64 Now)
{
	Note(Type, Text, Now);
	FLCResult R;
	R.bOk = true;
	R.Text = Text;
	return R;
}

FLCResult ULastCutGame::Act(TFunctionRef<FLCResult(int64)> Fn, bool bRequireOpen)
{
	const int64 Now = NowMs();
	Recharge(Now);
	if (bRequireOpen && State.Effort >= GOAL) return Fail(State.bPaid ? TEXT("本轮红包已领取。") : TEXT("红包已达标，可以领取了。"));
	FLCResult Result = Fn(Now);
	if (Result.bOk)
	{
		Save();
		Broadcast(Now);
	}
	return Result;
}

int64 ULastCutGame::MaxShareEffort(int64 Upper) const
{
	// Search in persisted fixed-point units; this also handles curve boundaries.
	const int64 Target = ProgressUnits(State.Effort) + 3000000;
	int64 Lo = State.Effort, Hi = FMath::Min(GOAL, Upper);
	while (Lo < Hi)
	{
		const int64 Mid = (Lo + Hi + 1) / 2;
		if (ProgressUnits(Mid) <= Target) Lo = Mid;
		else Hi = Mid - 1;
	}
	return Lo;
}

FLCResult ULastCutGame::Advance(const FString& Type, FString Story, double Power, int64 Now)
{
	const int64 Before = ProgressUnits(State.Effort);
	Power *= 1 + 0.1 * Lvl(TEXT("power"));
	if (State.bBoostArmed)
	{
		Power *= 2;
		State.bBoostArmed = false;
		Story += TEXT("，翻倍卡生效");
	}
	// Always let the player see the advertised final 0.001% before the payout.
	int64 Target = State.Effort + (int64)FMath::FloorToDouble(Power * SCALE + 0.5);
	if (Type == TEXT("share")) Target = MaxShareEffort(Target);
	if (ProgressUnits(Target) == Before) Target = FMath::Min(GOAL, State.Effort + 10);
	State.Effort = FMath::Min(State.Effort < FINAL_GATE ? FINAL_GATE : GOAL, Target);
	State.Actions++;
	State.DayActions++;
	const int64 After = ProgressUnits(State.Effort);
	const double Delta = (After - Before) / 1e6;
	FLCResult R = Success(Type, Story + TEXT("，进度 +") + Pct(Delta) + TEXT("%。"), Now);
	R.Delta = Delta;
	R.Progress = After / 1e6;
	if (State.Effort == GOAL) Note(TEXT("goal"), TEXT("最后一点凑齐，100 元游戏红包等待领取。"), Now);
	return R;
}

FLCResult ULastCutGame::NoGain(const FString& Type, const FString& WhoName, const FString& Reply, int64 Now, const FString& Outcome)
{
	State.Actions++;
	State.DayActions++;
	FLCResult R = Success(Type, WhoName + TEXT("：") + Reply, Now);
	R.Outcome = Outcome;
	R.Reply = Reply;
	R.Progress = ProgressUnits(State.Effort) / 1e6;
	return R;
}

FLCResult ULastCutGame::Draw(const FString& Kind)
{
	return Act([&](int64 Now)
	{
		const bool bWheel = Kind == TEXT("wheel");
		if (!bWheel && Kind != TEXT("card")) return Fail(TEXT("请选择转盘或抽卡。"));
		if (!State.Spins) return Fail(TEXT("今日抽奖次数暂时用完，稍等补充或使用加抽券。"));
		State.Spins--;
		State.Stats.FindOrAdd(TEXT("draw"))++;
		if (!State.NextSpinAt) State.NextSpinAt = Now + RefillMs();
		const int32 Slot = RandomInt(4);
		const FString Label = bWheel ? WHEEL_LABELS[Slot] : CARD_LABELS[Slot];
		const int32 Power = State.Draws < 3 ? 10 : (bWheel ? WHEEL_POWER[Slot] : CARD_POWER[Slot]);
		State.Draws++;
		FLCResult R = Advance(Kind, FString(bWheel ? TEXT("转盘转到") : TEXT("抽到")) + TEXT("「") + Label + TEXT("」"), Power, Now);
		R.Slot = Slot;
		R.Label = Label;
		return R;
	});
}

FLCResult ULastCutGame::Social(bool bShare, const FString& Id)
{
	return Act([&](int64 Now)
	{
		const FTarget* Options = bShare ? GROUPS : CONTACTS;
		TArray<FString>& Used = bShare ? State.Groups : State.Contacts;
		TArray<FString>& Failed = bShare ? State.FailedGroups : State.FailedContacts;
		const FString Type = bShare ? TEXT("share") : TEXT("invite");
		const FTarget* Who = nullptr;
		for (int32 i = 0; i < 3; ++i) if (Id == Options[i].Id) Who = &Options[i];
		if (!Who) return Fail(TEXT("没有找到这位助力对象。"));
		if (Used.Contains(Id)) return Fail(TEXT("本轮已经从这里获得过助力。"));
		if (Failed.Contains(Id)) return Fail(TEXT("今天已经试过，明天再来。"));
		State.Stats.FindOrAdd(TEXT("social"))++;
		if (Random() * 100 >= FMath::Min(98, Who->Chance + 8 * Lvl(TEXT("network"))))
		{
			Failed.Add(Id);
			return NoGain(Type, Who->Name, bShare ? TEXT("消息沉下去了，今天没人接单。") : TEXT("今天不太方便，下次再找我吧。"), Now);
		}
		Used.Add(Id);
		double Power = Who->Power;
		if (bShare)
		{
			const int64 Range = MaxShareEffort(State.Effort + Who->Power * SCALE) - State.Effort;
			const int64 Minimum = FMath::Max<int64>(1, (Range + 3) / 4);
			Power = (Minimum + (int64)FMath::FloorToDouble(Random() * (Range - Minimum + 1))) / (double)SCALE;
		}
		FLCResult R = Advance(Type, FString(bShare ? TEXT("转发到") : TEXT("邀请新客")) + TEXT("「") + Who->Name + TEXT("」成功"), Power, Now);
		R.Outcome = TEXT("helped");
		R.Reply = bShare ? TEXT("群里有人点开了你的链接。") : TEXT("已帮你注册，看看收到没有？");
		return R;
	});
}

FLCResult ULastCutGame::Share(const FString& Id) { return Social(true, Id); }
FLCResult ULastCutGame::Invite(const FString& Id) { return Social(false, Id); }

FLCResult ULastCutGame::Visit(const FString& Id, const FString& Approach)
{
	return Act([&](int64 Now)
	{
		const int32 Index = NeighborIndex(Id);
		if (Index == INDEX_NONE || !(Approach == TEXT("direct") || Approach == TEXT("chat") || Approach == TEXT("gift")))
			return Fail(TEXT("没有找到这位邻居或这种拜访方式。"));
		const FNeighbor& Who = NEIGHBORS[Index];
		const FLCNeighborView Contact = NeighborView(Index, true);
		const bool bGift = Approach == TEXT("gift");
		if (Contact.bUsed && !(bGift && Contact.bGiftReturnAvailable))
		{
			return Fail(Contact.bGiftReturnUsed ? TEXT("今天的携礼回访已结束，明天再来。") :
				Contact.bPendingGift ? TEXT("对方正在等约好的曲奇。") : TEXT("今天已经开过口，还可以带曲奇回访一次。"));
		}
		if (bGift && !State.bGiftArmed && !State.Inventory.FindRef(TEXT("gift"))) return Fail(TEXT("先买一份曲奇伴手礼，再来送礼。"));
		if (bGift)
		{
			if (State.bGiftArmed) State.bGiftArmed = false;
			else State.Inventory.FindOrAdd(TEXT("gift"))--;
			State.Stats.FindOrAdd(TEXT("gift"))++;
		}
		State.Stats.FindOrAdd(TEXT("visit"))++;
		if (Contact.bUsed) State.ReturnVisits.Add(Id, Contact.FirstOutcome);
		else State.Neighbors.Add(Id);
		const bool bHelped = Contact.bPendingGift || Random() * 100 < Contact.Chance(Approach);
		const int32 Growth = Approach == TEXT("direct") ? (bHelped ? 1 : 0) : 2;
		int32& Fam = State.Familiarity.FindOrAdd(Id);
		Fam = FMath::Min(12, Fam + Growth);
		State.Outcomes.Add(Id, bHelped ? TEXT("helped") : TEXT("declined"));
		if (!bHelped)
		{
			if (!bGift && Id != TEXT("aunt") && Random() < 0.6)
			{
				State.Outcomes.Add(Id, TEXT("requestedGift"));
				const FString Reply = Id == TEXT("chen") ? TEXT("我一会儿上夜班，能帮我带包曲奇垫垫肚子吗？你带来，我就点。") :
					TEXT("刚沏好茶，还缺口点心。今天给我捎包曲奇，回来我就帮你。");
				return NoGain(TEXT("visit"), Who.Name, Reply, Now, TEXT("requestedGift"));
			}
			const FString Reply = Contact.bUsed ? TEXT("谢谢你特意再跑一趟。曲奇我收下了，这次确实腾不出手。") :
				bGift ? TEXT("曲奇我收下了，今天手头忙，改天再帮你。") :
				Approach == TEXT("chat") ? TEXT("聊得挺开心，今天先不点链接了。") : TEXT("咱们下次熟一点再说吧。");
			return NoGain(TEXT("visit"), Who.Name, Reply, Now);
		}
		FString FirstReply;
		if (Id == TEXT("aunt")) FirstReply = TEXT("这还用说？我也跟小陈、周叔打声招呼。");
		else if (Id == TEXT("chen")) FirstReply = Approach == TEXT("chat") ? TEXT("说起上回那场球，我还记得！来，我点一下。") : TEXT("我帮你点上了，有空再聊。");
		else FirstReply = bGift ? TEXT("这曲奇我喜欢。链接拿来，我给你点。") : TEXT("街坊邻居的，我也帮你一把。");
		const FString Story = FString(Contact.bUsed ? TEXT("携礼回访「") : TEXT("上门拜访「")) + Who.Name + TEXT("」") + (bGift ? TEXT("，送出 1 份曲奇伴手礼") : TEXT(""));
		const FString Reply = Contact.bPendingGift ? TEXT("曲奇收到了，谢谢你跑这趟。说好了帮你，已经点上了！") :
			Contact.bUsed ? TEXT("还特意送来曲奇！这就翻开手机，帮你添个数。") : FirstReply;
		FLCResult R = Advance(TEXT("visit"), Story, Who.Power + (bGift ? 8 : 0), Now);
		R.Outcome = TEXT("helped");
		R.Reply = Reply;
		return R;
	});
}

FLCResult ULastCutGame::Buy(const FString& Id, int32 Qty)
{
	return Act([&](int64 Now)
	{
		const FProduct* P = nullptr;
		for (const FProduct& It : PRODUCTS) if (Id == It.Id) P = &It;
		if (!P) return Fail(TEXT("商店里没有这件商品。"));
		if (Qty < 1 || Qty > MAX_ORDER) return Fail(FString::Printf(TEXT("购买数量要在 1 到 %d 件之间。"), MAX_ORDER));
		const int64 Amount = P->Price * Qty;
		if (State.Wallet < Amount) return Fail(TEXT("银行卡余额不足。"));
		int64 Cashback = 0;
		for (int32 i = 0; i < Qty; ++i) Cashback += 200 + 100 * Lvl(TEXT("cashback")) + RandomInt(101);
		State.Stats.FindOrAdd(TEXT("buy")) += Qty;
		State.Wallet += Cashback - Amount;
		State.CashbackTotal += Cashback;
		State.Inventory.FindOrAdd(P->Item) += Qty;
		State.Orders += Qty;
		State.DayActions++;
		const FString Count = Qty > 1 ? FString::Printf(TEXT(" ×%d"), Qty) : FString();
		const FString Text = FString(TEXT("购买")) + P->Name + Count + TEXT(" ") + Money(Amount) + TEXT("，返现 ") + Money(Cashback) +
			TEXT("，得到") + ItemName(P->Item) + Count + TEXT("。");
		FLCResult R = Success(TEXT("buy"), Text, Now);
		R.Amount = Amount;
		R.Cashback = Cashback;
		R.Qty = Qty;
		return R;
	});
}

FLCResult ULastCutGame::Use(const FString& Item)
{
	return Act([&](int64 Now)
	{
		if (!State.Inventory.Contains(Item) || !State.Inventory.FindRef(Item)) return Fail(TEXT("背包中没有这件道具。"));
		FString Effect;
		if (Item == TEXT("ticket"))
		{
			if (State.Spins >= SpinCap()) return Fail(TEXT("抽奖次数已满，先抽一次再用券吧。"));
			State.Spins++;
			if (State.Spins >= SpinCap()) State.NextSpinAt = 0;
			Effect = TEXT("增加 1 次抽奖机会");
		}
		else
		{
			bool& Armed = Item == TEXT("boost") ? State.bBoostArmed : State.bGiftArmed;
			if (Armed) return Fail(TEXT("已有同类道具待使用。"));
			Armed = true;
			Effect = Item == TEXT("boost") ? TEXT("下一次成功助力翻倍") : TEXT("已备在手上，拜访时选择送礼即可送出");
		}
		State.Inventory.FindOrAdd(Item)--;
		State.DayActions++;
		return Success(TEXT("item"), TEXT("使用") + ItemName(Item) + TEXT("，") + Effect + TEXT("。"), Now);
	});
}

FLCResult ULastCutGame::NextDay()
{
	return Act([&](int64 Now)
	{
		if (!State.DayActions) return Fail(TEXT("今天还没开始活动。"));
		State.Day++;
		State.DayActions = 0;
		State.Neighbors.Reset();
		State.ReturnVisits.Reset();
		for (const FNeighbor& N : NEIGHBORS)
		{
			const FString* O = State.Outcomes.Find(N.Id);
			if (O && *O == TEXT("requestedGift")) State.Outcomes.Remove(N.Id);
		}
		State.FailedGroups.Reset();
		State.FailedContacts.Reset();
		State.Spins = SpinCap();
		State.NextSpinAt = 0;
		State.Errands = 0;
		for (auto& P : State.Stats) P.Value = 0;
		State.Quests = MakeQuests();
		const int64 Dividend = 400 * Lvl(TEXT("stake"));
		if (Dividend)
		{
			State.Wallet += Dividend;
			Note(TEXT("dividend"), TEXT("便利店分红 ") + Money(Dividend) + TEXT(" 到账。"), Now);
		}
		FLCResult R = Success(TEXT("day"), FString::Printf(TEXT("来到第 %d 天，邻居可以再次拜访，抽奖次数补满，公告栏贴出了新任务。"), State.Day), Now);
		R.Amount = Dividend;
		return R;
	});
}

FLCResult ULastCutGame::Claim()
{
	return Act([&](int64 Now)
	{
		if (State.bPaid) return Fail(TEXT("这笔游戏红包已经到账。"));
		if (State.Effort != GOAL) return Fail(TEXT("进度达到 100% 后即可领取。"));
		State.Wallet += REWARD;
		State.bPaid = true;
		FLCResult R = Success(TEXT("claim"), TEXT("100 元游戏红包到账。"), Now);
		R.Amount = REWARD;
		return R;
	}, false);
}

FLCResult ULastCutGame::NewRound()
{
	return Act([&](int64 Now)
	{
		if (!State.bPaid) return Fail(TEXT("请先完成并领取本轮红包。"));
		FLCState Next = Fresh(State.Round + 1, Now);
		Next.Wallet = State.Wallet;
		Next.CashbackTotal = State.CashbackTotal;
		Next.Orders = State.Orders;
		Next.Inventory = State.Inventory;
		Next.bBoostArmed = State.bBoostArmed;
		Next.bGiftArmed = State.bGiftArmed;
		Next.Familiarity = State.Familiarity;
		Next.Log = State.Log;
		Next.Upgrades = State.Upgrades;
		Next.Spins = SpinCap(Next);
		State = Next;
		return Success(TEXT("round"), FString::Printf(TEXT("第 %d 轮红包活动开始，钱包、背包和街坊交情已保留。"), State.Round), Now);
	}, false);
}

FLCResult ULastCutGame::Errand()
{
	return Act([&](int64 Now)
	{
		if (State.Errands >= ErrandCap()) return Fail(TEXT("今天的跑腿活儿都干完了，明天再来。"));
		State.Errands++;
		State.Stats.FindOrAdd(TEXT("errand"))++;
		State.DayActions++;
		const int64 Pay = 800 + 300 * Lvl(TEXT("errand")) + RandomInt(201);
		State.Wallet += Pay;
		const FString Job = ERRANDS[RandomInt(UE_ARRAY_COUNT(ERRANDS))];
		FString Text = TEXT("跑腿：") + Job + TEXT("，李老板付了 ") + Money(Pay) + TEXT("。");
		if (Random() < 0.25)
		{
			State.Inventory.FindOrAdd(TEXT("gift"))++;
			Text += TEXT("还顺手塞给你一包曲奇。");
		}
		FLCResult R = Success(TEXT("errand"), Text, Now);
		R.Amount = Pay;
		R.Label = Job;
		return R;
	}, false);
}

FLCResult ULastCutGame::Upgrade(const FString& Id)
{
	return Act([&](int64 Now)
	{
		const FUpgrade* U = FindUpgrade(Id);
		if (!U) return Fail(TEXT("没有这项升级。"));
		const int32 Level = Lvl(Id);
		if (Level >= U->Max) return Fail(FString(U->Name) + TEXT("已经满级。"));
		const int64 Cost = U->Costs[Level];
		if (State.Wallet < Cost) return Fail(TEXT("钱包余额不足，还差 ") + Money(Cost - State.Wallet) + TEXT("。"));
		State.Wallet -= Cost;
		State.Upgrades.Add(Id, Level + 1);
		if (Id == TEXT("spin"))
		{
			State.Spins = FMath::Min(SpinCap(), State.Spins + 1);
			if (State.Spins >= SpinCap()) State.NextSpinAt = 0;
		}
		FLCResult R = Success(TEXT("upgrade"), FString::Printf(TEXT("升级「%s」到 Lv.%d：%s。"), U->Name, Level + 1, U->Desc), Now);
		R.Amount = Cost;
		return R;
	}, false);
}

FLCResult ULastCutGame::ClaimQuest(int32 Index)
{
	return Act([&](int64 Now)
	{
		if (!State.Quests.IsValidIndex(Index)) return Fail(TEXT("没有这项任务。"));
		FLCQuestSlot& Q = State.Quests[Index];
		if (Q.bClaimed) return Fail(TEXT("这项任务的奖励已经领过了。"));
		const FQuest* D = FindQuest(Q.Id);
		if (!D) return Fail(TEXT("没有这项任务。"));
		if (State.Stats.FindRef(Q.Id) < D->Goal) return Fail(FString(TEXT("任务还没完成：")) + D->Text + TEXT("。"));
		Q.bClaimed = true;
		if (D->Cash) State.Wallet += D->Cash;
		else State.Inventory.FindOrAdd(D->Item)++;
		const FString Reward = D->Cash ? Money(D->Cash) : ItemName(D->Item) + TEXT(" ×1");
		FLCResult R = Success(TEXT("quest"), FString(TEXT("完成每日任务「")) + D->Text + TEXT("」，获得 ") + Reward + TEXT("。"), Now);
		R.Amount = D->Cash;
		return R;
	}, false);
}
