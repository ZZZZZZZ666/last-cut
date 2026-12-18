#include "LCHud.h"
#include "Player/LCPlayerController.h"
#include "Game/LastCutGame.h"
#include "Blueprint/WidgetTree.h"
#include "Components/CanvasPanel.h"
#include "Components/CanvasPanelSlot.h"
#include "Components/VerticalBox.h"
#include "Components/VerticalBoxSlot.h"
#include "Components/HorizontalBox.h"
#include "Components/HorizontalBoxSlot.h"
#include "Components/TextBlock.h"
#include "Components/Border.h"
#include "Components/BorderSlot.h"
#include "Components/ScrollBox.h"
#include "Components/SizeBox.h"
#include "Components/UniformGridPanel.h"
#include "Components/UniformGridSlot.h"
#include "Components/EditableTextBox.h"
#include "Components/Slider.h"
#include "Engine/Texture2D.h"
#include "Misc/DateTime.h"

using namespace LCUI;

namespace
{
	UTexture2D* Tex(const FString& InName)
	{
		const FString Name = InName.Replace(TEXT("-"), TEXT("_"));
		return LoadObject<UTexture2D>(nullptr, *FString::Printf(TEXT("/Game/LastCut/UI/%s.%s"), *Name, *Name), nullptr, LOAD_NoWarn | LOAD_Quiet);
	}

	struct FVisitLines { const TCHAR* Room; const TCHAR* Opening; const TCHAR* Direct; const TCHAR* Chat; const TCHAR* Gift; };
	const TMap<FString, FVisitLines>& Visits()
	{
		static const TMap<FString, FVisitLines> V = {
			{TEXT("aunt"), {TEXT("101"), TEXT("来啦？刚买的菜还没择完，进来坐。"), TEXT("阿姨，再帮我点一下呗？"), TEXT("今天菜市场的番茄新鲜吗？"), TEXT("给您带了盒曲奇，配茶吃。")}},
			{TEXT("chen"), {TEXT("102"), TEXT("刚到家。怎么了，是楼下又招领快递吗？"), TEXT("有空帮我点个红包吗？"), TEXT("昨晚那场球，你看到加时了吗？"), TEXT("买了盒曲奇，要不要尝尝？")}},
			{TEXT("zhou"), {TEXT("103"), TEXT("你好。咱们是不是在楼道里见过？"), TEXT("周叔，能帮我砍一刀吗？"), TEXT("您门口那盆花，冬天怎么养？"), TEXT("听说您爱喝茶，带点曲奇配茶。")}}};
		return V;
	}
	const TMap<FString, FString> DoorToNeighbor = {{TEXT("neighbor1"), TEXT("aunt")}, {TEXT("neighbor2"), TEXT("chen")}, {TEXT("neighbor3"), TEXT("zhou")}};

	struct FLCItemInfo { const TCHAR* Name; const TCHAR* Desc; const TCHAR* Icon; };
	const TMap<FString, FLCItemInfo>& Items()
	{
		static const TMap<FString, FLCItemInfo> I = {
			{TEXT("ticket"), {TEXT("加抽券"), TEXT("恢复 1 次抽奖机会"), TEXT("T_wheel-icon")}},
			{TEXT("boost"), {TEXT("翻倍卡"), TEXT("下一次成功助力的力度翻倍"), TEXT("T_hand")}},
			{TEXT("gift"), {TEXT("拜访伴手礼"), TEXT("拜访时送给邻居，提高答应的机会"), TEXT("T_bag-icon")}}};
		return I;
	}
	const TCHAR* ItemOrder[] = {TEXT("ticket"), TEXT("boost"), TEXT("gift")};

	FString PageTitle(const FString& Page)
	{
		static const TMap<FString, FString> T = {{TEXT("home"), TEXT("砍价活动")}, {TEXT("draw"), TEXT("幸运抽奖")}, {TEXT("share"), TEXT("转发活动链接")},
			{TEXT("invite"), TEXT("邀请新用户")}, {TEXT("shop"), TEXT("返现商城")}, {TEXT("inventory"), TEXT("我的背包")}, {TEXT("grow"), TEXT("成长升级")}};
		const FString* F = T.Find(Page);
		return F ? *F : FString();
	}

	FString Money(int64 C) { return ULastCutGame::Money(C); }
	FString Pct(double V) { return ULastCutGame::Pct(V); }

	UCanvasPanelSlot* Place(UCanvasPanel* Canvas, UWidget* W, const FAnchors& Anchors, const FVector2D& Alignment, const FVector2D& Pos, bool bAuto = true, const FVector2D& Size = FVector2D::ZeroVector)
	{
		UCanvasPanelSlot* S = Canvas->AddChildToCanvas(W);
		S->SetAnchors(Anchors);
		S->SetAlignment(Alignment);
		S->SetPosition(Pos);
		S->SetAutoSize(bAuto);
		if (!bAuto) S->SetSize(Size);
		return S;
	}
}

ULastCutGame* ULCHud::Game() const { return ULastCutGame::Get(this); }

void ULCHud::Init(ALCPlayerController* InPC)
{
	PC = InPC;
	if (ULastCutGame* G = Game())
	{
		if (G->Settings()) bQuestbarOpen = G->Settings()->bQuestbarOpen;
	}
}

TSharedRef<SWidget> ULCHud::RebuildWidget()
{
	if (WidgetTree && !WidgetTree->RootWidget) BuildLayout();
	return Super::RebuildWidget();
}

// ---------------------------------------------------------------- layout

void ULCHud::BuildLayout()
{
	const FBuilder Bd = B();
	RootCanvas = WidgetTree->ConstructWidget<UCanvasPanel>(UCanvasPanel::StaticClass(), TEXT("Root"));
	WidgetTree->RootWidget = RootCanvas;

	// Top left: where we are, and the quest bar.
	{
		UVerticalBox* V = Bd.VBox();
		PlaceText = Bd.Text(TEXT("我的出租屋"), 22, White, true, false);
		ModeText = Bd.Text(TEXT("我正拿着手机"), 14, FLinearColor(1, 1, 1, 0.8f), false, false);
		FBuilder::Add(V, PlaceText, FMargin(0));
		FBuilder::Add(V, ModeText, FMargin(0, 2, 0, 10));

		UVerticalBox* Q = Bd.VBox();
		UHorizontalBox* Head = Bd.HBox();
		FBuilder::AddH(Head, Bd.Text(TEXT("任务"), 15, White, true, false), FMargin(0, 0, 8, 0), true);
		QuestbarCount = Bd.Text(TEXT("0/3"), 13, Gold, true, false);
		FBuilder::AddH(Head, QuestbarCount, FMargin(0, 0, 8, 0));
		FBuilder::AddH(Head, Bd.Text(TEXT("T 收起"), 11, FLinearColor(1, 1, 1, 0.55f), false, false), FMargin(0));
		FBuilder::Add(Q, Head, FMargin(0, 0, 0, 6));
		QuestbarBody = Bd.VBox();
		FBuilder::Add(Q, QuestbarBody, FMargin(0));
		USizeBox* QS = WidgetTree->ConstructWidget<USizeBox>();
		QS->SetWidthOverride(300);
		QS->SetContent(Bd.Box(Q, Glass, 14, FMargin(14, 12)));
		QuestbarRoot = QS;
		FBuilder::Add(V, QS, FMargin(0));
		Place(RootCanvas, V, FAnchors(0, 0), FVector2D(0, 0), FVector2D(28, 24));
	}
	// Top right: day, wallet and cashback.
	{
		UHorizontalBox* H = Bd.HBox();
		auto Chip = [&](const FString& Label, TObjectPtr<UTextBlock>& Out)
		{
			UVerticalBox* C = Bd.VBox();
			FBuilder::Add(C, Bd.Text(Label, 11, FLinearColor(1, 1, 1, 0.6f), false, false), FMargin(0));
			Out = Bd.Text(TEXT("-"), 18, White, true, false);
			FBuilder::Add(C, Out, FMargin(0));
			FBuilder::AddH(H, Bd.Box(C, Glass, 12, FMargin(14, 8)), FMargin(8, 0, 0, 0));
		};
		Chip(TEXT("日子"), DayText);
		Chip(TEXT("游戏钱包"), WalletText);
		Chip(TEXT("累计返现"), CashbackText);
		UVerticalBox* V = Bd.VBox();
		FBuilder::Add(V, H, FMargin(0, 0, 0, 6));
		SavedText = Bd.Text(TEXT("本地自动存档"), 11, FLinearColor(1, 1, 1, 0.55f), false, false);
		SavedText->SetJustification(ETextJustify::Right);
		FBuilder::Add(V, SavedText, FMargin(0));
		Place(RootCanvas, V, FAnchors(1, 0), FVector2D(1, 0), FVector2D(-28, 24));
	}
	// Top centre: notices.
	{
		Notices = Bd.VBox();
		USizeBox* S = WidgetTree->ConstructWidget<USizeBox>();
		S->SetWidthOverride(560);
		S->SetContent(Notices);
		Place(RootCanvas, S, FAnchors(0.5f, 0), FVector2D(0.5f, 0), FVector2D(0, 24));
	}
	// Centre: crosshair dot.
	{
		USizeBox* S = WidgetTree->ConstructWidget<USizeBox>();
		S->SetWidthOverride(6);
		S->SetHeightOverride(6);
		S->SetContent(Bd.Box(nullptr, FLinearColor(1, 1, 1, 0.85f), 3, FMargin(0)));
		Crosshair = S;
		Place(RootCanvas, S, FAnchors(0.5f, 0.5f), FVector2D(0.5f, 0.5f), FVector2D(0, 0));
	}
	// Bottom centre: the interaction prompt.
	{
		UHorizontalBox* H = Bd.HBox();
		FBuilder::AddH(H, Bd.Box(Bd.Text(TEXT("E"), 15, Ink, true, false), Gold, 6, FMargin(9, 3)), FMargin(0, 0, 10, 0));
		InteractText = Bd.Text(TEXT("互动"), 17, White, true, false);
		FBuilder::AddH(H, InteractText, FMargin(0));
		InteractBox = Bd.Box(H, Glass, 22, FMargin(14, 9, 18, 9));
		InteractBox->SetVisibility(ESlateVisibility::Collapsed);
		Place(RootCanvas, InteractBox, FAnchors(0.5f, 1), FVector2D(0.5f, 1), FVector2D(0, -150));
	}
	// Bottom left: destinations and key hints.
	{
		UVerticalBox* V = Bd.VBox();
		FBuilder::Add(V, Bd.Text(TEXT("前往（数字键自动走过去）"), 12, FLinearColor(1, 1, 1, 0.65f), false, false), FMargin(0, 0, 0, 6));
		Destinations = Bd.VBox();
		FBuilder::Add(V, Destinations, FMargin(0));
		UBorder* Box = Bd.Box(V, Glass, 14, FMargin(14, 10));
		HintBar = Box;
		Place(RootCanvas, Box, FAnchors(0, 1), FVector2D(0, 1), FVector2D(28, -28));

		UTextBlock* Keys = Bd.Text(TEXT("WASD 走动 · Shift 奔跑 · 鼠标环顾 · E 互动 · Q 手机 · T 任务栏 · L 记录 · F1 指南 · Esc 设置"), 12, FLinearColor(1, 1, 1, 0.7f), false, false);
		Place(RootCanvas, Bd.Box(Keys, Glass, 10, FMargin(12, 6)), FAnchors(0.5f, 1), FVector2D(0.5f, 1), FVector2D(0, -24));
	}
	// The phone, on the right.
	{
		UVerticalBox* Screen = Bd.VBox();
		// Status bar.
		UHorizontalBox* Status = Bd.HBox();
		PhoneTime = Bd.Text(TEXT("09:41"), 13, Ink, true, false);
		FBuilder::AddH(Status, PhoneTime, FMargin(0), true);
		FBuilder::AddH(Status, Bd.Text(TEXT("5G  ▮▮▮  92%"), 11, Ink, true, false), FMargin(0));
		FBuilder::Add(Screen, Bd.Box(Status, FLinearColor::Transparent, 0, FMargin(22, 12, 22, 4)), FMargin(0));
		// Title bar.
		UHorizontalBox* Title = Bd.HBox();
		ULCButton* Back = Bd.Button(TEXT("‹ 返回"), [this]() { NavigatePhone(TEXT("home")); }, FLinearColor::Transparent, Ink, true, 14);
		PhoneBack = Back;
		FBuilder::AddH(Title, Back, FMargin(0, 0, 4, 0));
		PhoneTitle = Bd.Text(TEXT("砍价活动"), 17, Ink, true, false);
		FBuilder::AddH(Title, PhoneTitle, FMargin(0), true);
		FBuilder::AddH(Title, Bd.Button(TEXT("放下 Q"), [this]() { if (PC) PC->TogglePhone(); }, Line, Ink, true, 12), FMargin(0));
		FBuilder::Add(Screen, Bd.Box(Title, FLinearColor::Transparent, 0, FMargin(14, 2, 14, 8)), FMargin(0));
		// Content.
		PhoneView = WidgetTree->ConstructWidget<UScrollBox>();
		PhoneView->SetScrollBarVisibility(ESlateVisibility::Collapsed);
		UVerticalBoxSlot* ViewSlot = Screen->AddChildToVerticalBox(Bd.Box(PhoneView, FLinearColor::Transparent, 0, FMargin(14, 0, 14, 6)));
		ViewSlot->SetSize(FSlateChildSize(ESlateSizeRule::Fill));
		// Dock.
		Dock = Bd.HBox();
		FBuilder::Add(Screen, Bd.Box(Dock, FLinearColor(1, 1, 1, 0.96f), 0, FMargin(8, 8, 8, 14)), FMargin(0));

		UBorder* ScreenBox = Bd.Box(Screen, Paper, 34, FMargin(0));
		UBorder* Bezel = Bd.Box(ScreenBox, FLinearColor(0.06f, 0.06f, 0.07f, 1), 44, FMargin(11));
		USizeBox* Size = WidgetTree->ConstructWidget<USizeBox>();
		Size->SetWidthOverride(400);
		Size->SetHeightOverride(800);
		Size->SetContent(Bezel);
		PhoneRoot = Size;
		Place(RootCanvas, Size, FAnchors(0.5f, 0.5f), FVector2D(0, 0.5f), FVector2D(120, 10));
	}
	// Modal dialog layer.
	{
		UVerticalBox* CardBox = Bd.VBox();
		UHorizontalBox* Head = Bd.HBox();
		ModalTitle = Bd.Text(TEXT(""), 21, Ink, true, false);
		FBuilder::AddH(Head, ModalTitle, FMargin(0), true);
		FBuilder::AddH(Head, Bd.Button(TEXT("×"), [this]() { CloseModal(); }, Line, Ink, true, 16), FMargin(0));
		FBuilder::Add(CardBox, Head, FMargin(0, 0, 0, 12));
		UScrollBox* Scroll = WidgetTree->ConstructWidget<UScrollBox>();
		ModalBody = Bd.VBox();
		Scroll->AddChild(ModalBody);
		USizeBox* Max = WidgetTree->ConstructWidget<USizeBox>();
		Max->SetMaxDesiredHeight(640);
		Max->SetContent(Scroll);
		FBuilder::Add(CardBox, Max, FMargin(0));
		USizeBox* Width = WidgetTree->ConstructWidget<USizeBox>();
		Width->SetWidthOverride(600);
		Width->SetContent(Bd.Box(CardBox, Paper, 22, FMargin(26, 22)));
		UBorder* Dim = Bd.Box(Width, FLinearColor(0, 0, 0, 0.45f), 0, FMargin(0));
		if (UBorderSlot* BS = Cast<UBorderSlot>(Width->Slot)) { BS->SetHorizontalAlignment(HAlign_Center); BS->SetVerticalAlignment(VAlign_Center); }
		ModalRoot = Dim;
		Place(RootCanvas, Dim, FAnchors(0, 0, 1, 1), FVector2D(0, 0), FVector2D(0, 0), false, FVector2D(0, 0));
		Dim->SetVisibility(ESlateVisibility::Collapsed);
	}
	// Dock buttons.
	const TCHAR* DockPages[][2] = {{TEXT("home"), TEXT("首页")}, {TEXT("shop"), TEXT("商城")}, {TEXT("inventory"), TEXT("背包")}, {TEXT("grow"), TEXT("成长")}};
	for (const auto& D : DockPages)
	{
		const FString Id = D[0];
		FBuilder::AddH(Dock, Bd.Button(D[1], [this, Id]() { NavigatePhone(Id); }, FLinearColor::Transparent, Ink, true, 13), FMargin(2, 0), true);
	}
}

void ULCHud::ApplyInputMode()
{
	if (PC) PC->RefreshInputMode();
}

// ---------------------------------------------------------------- refresh

void ULCHud::Refresh(const FLCView& S)
{
	State = S;
	bHaveState = true;
	if (!WalletText) return;
	WalletText->SetText(FText::FromString(Money(S.Wallet)));
	CashbackText->SetText(FText::FromString(Money(S.CashbackTotal)));
	DayText->SetText(FText::FromString(FString::Printf(TEXT("DAY %02d"), S.Day)));
	SavedText->SetText(FText::FromString(S.bStorageOK ? TEXT("本地自动存档") : TEXT("存档不可用 · 本次可继续")));
	PhoneTime->SetText(FText::FromString(FDateTime::Now().ToString(TEXT("%H:%M"))));
	RefreshQuestbar();
	LogNotices();
	const FString Key = FString::Printf(TEXT("%d|%lld|%s|%d"), S.Round, S.Log.Num() ? S.Log[0].Time : 0, S.Log.Num() ? *S.Log[0].Text : TEXT(""), S.Spins);
	if (Key != ViewStamp)
	{
		ViewStamp = Key;
		if (!bDrawBusy) RefreshPhone();
		WorldStamp.Reset();
		RefreshDestinations();
	}
	if (Countdown) Countdown->SetText(FText::FromString(S.Spins < S.SpinCap ? FString::Printf(TEXT("· %d 秒后补充"), S.SpinWait) : FString()));
}

void ULCHud::RefreshQuestbar()
{
	const FBuilder Bd = B();
	QuestbarBody->ClearChildren();
	int32 Claimed = 0;
	for (const FLCQuestView& Q : State.Quests) Claimed += Q.bClaimed ? 1 : 0;
	QuestbarCount->SetText(FText::FromString(FString::Printf(TEXT("%d/%d"), Claimed, State.Quests.Num())));
	QuestbarBody->SetVisibility(bQuestbarOpen ? ESlateVisibility::Visible : ESlateVisibility::Collapsed);
	const FString Goal = State.bPaid ? TEXT("已到账") : State.bReady ? TEXT("可领取") : Pct(State.Progress) + TEXT("%");
	UHorizontalBox* Main = Bd.HBox();
	FBuilder::AddH(Main, Bd.Text(TEXT("主线 · 百元红包"), 13, FLinearColor(1, 1, 1, 0.85f), false, false), FMargin(0), true);
	FBuilder::AddH(Main, Bd.Text(Goal, 15, Gold, true, false), FMargin(0));
	FBuilder::Add(QuestbarBody, Main, FMargin(0, 0, 0, 4));
	FBuilder::Add(QuestbarBody, Bd.Bar(State.Progress / 100.f, Gold, 6, FLinearColor(1, 1, 1, 0.18f)), FMargin(0, 0, 0, 10));
	bool bHint = false;
	for (const FLCQuestView& Q : State.Quests)
	{
		UHorizontalBox* R = Bd.HBox();
		const FString Check = Q.bClaimed ? TEXT("✓") : Q.bDone ? TEXT("!") : TEXT("·");
		FBuilder::AddH(R, Bd.Text(Check, 13, Q.bDone && !Q.bClaimed ? Gold : FLinearColor(1, 1, 1, 0.7f), true, false), FMargin(0, 0, 8, 0));
		FBuilder::AddH(R, Bd.Text(Q.Text, 13, FLinearColor(1, 1, 1, Q.bClaimed ? 0.45f : 0.9f), false, false), FMargin(0), true);
		const FString Tail = Q.bClaimed ? TEXT("已领") : Q.bDone ? TEXT("领 ") + Q.Reward : FString::Printf(TEXT("%d/%d"), Q.Progress, Q.Goal);
		FBuilder::AddH(R, Bd.Text(Tail, 12, Q.bDone && !Q.bClaimed ? Gold : FLinearColor(1, 1, 1, 0.6f), false, false), FMargin(0));
		FBuilder::Add(QuestbarBody, R, FMargin(0, 0, 0, 4));
		bHint |= Q.bDone && !Q.bClaimed;
	}
	if (bHint) FBuilder::Add(QuestbarBody, Bd.Text(TEXT("去公告栏或手机首页领奖"), 12, Gold, false, false), FMargin(0, 4, 0, 0));
}

void ULCHud::ToggleQuestbar()
{
	bQuestbarOpen = !bQuestbarOpen;
	if (ULastCutGame* G = Game()) { if (G->Settings()) { G->Settings()->bQuestbarOpen = bQuestbarOpen; G->SaveSettings(); } }
	RefreshQuestbar();
}

void ULCHud::LogNotices()
{
	auto KeyOf = [](const FLCLogEntry& E) { return FString::Printf(TEXT("%lld|%s"), E.Time, *E.Text); };
	if (!bSeenLogInit)
	{
		bSeenLogInit = true;
		SeenLog = State.Log.Num() ? KeyOf(State.Log[0]) : FString();
		return;
	}
	TArray<const FLCLogEntry*> Fresh;
	for (const FLCLogEntry& E : State.Log)
	{
		if (KeyOf(E) == SeenLog || Fresh.Num() >= 3) break;
		Fresh.Add(&E);
	}
	if (State.Log.Num()) SeenLog = KeyOf(State.Log[0]);
	for (int32 i = Fresh.Num() - 1; i >= 0; --i) Toast(Fresh[i]->Text, ULastCutGame::CategoryName(Fresh[i]->Type));
}

void ULCHud::Toast(const FString& Text, const FString& Tag)
{
	if (Text.IsEmpty() || !Notices) return;
	const double Now = FPlatformTime::Seconds();
	for (auto It = RecentNotices.CreateIterator(); It; ++It) if (Now - It.Value() > 4.0) It.RemoveCurrent();
	if (RecentNotices.Contains(Text)) return;
	RecentNotices.Add(Text, Now);
	const FBuilder Bd = B();
	UHorizontalBox* H = Bd.HBox();
	if (!Tag.IsEmpty()) FBuilder::AddH(H, Bd.Box(Bd.Text(Tag, 12, Ink, true, false), Gold, 6, FMargin(7, 2)), FMargin(0, 0, 10, 0));
	FBuilder::AddH(H, Bd.Text(Text, 15, White, false, true), FMargin(0), true);
	UBorder* N = Bd.Box(H, FLinearColor(0.03f, 0.03f, 0.035f, 0.78f), 14, FMargin(14, 9));
	Notices->InsertChildAt(0, N);
	if (UVerticalBoxSlot* S = Cast<UVerticalBoxSlot>(N->Slot)) S->SetPadding(FMargin(0, 0, 0, 6));
	NoticeItems.Insert({N, 0.f}, 0);
	while (NoticeItems.Num() > 4)
	{
		if (UWidget* W = NoticeItems.Last().Widget.Get()) W->RemoveFromParent();
		NoticeItems.Pop();
	}
}

void ULCHud::NativeTick(const FGeometry& MyGeometry, float DT)
{
	Super::NativeTick(MyGeometry, DT);
	for (int32 i = NoticeItems.Num() - 1; i >= 0; --i)
	{
		FNotice& N = NoticeItems[i];
		N.Age += DT;
		UWidget* W = N.Widget.Get();
		if (!W) { NoticeItems.RemoveAt(i); continue; }
		const float Alpha = N.Age < 0.3f ? N.Age / 0.3f : N.Age > 4.2f ? FMath::Max(0.f, 1.f - (N.Age - 4.2f) / 0.45f) : 1.f;
		W->SetRenderOpacity(Alpha);
		if (N.Age > 4.7f) { W->RemoveFromParent(); NoticeItems.RemoveAt(i); }
	}
	// Wheel animation: the highlight runs round the four prizes, slowing down onto the result.
	if (bDrawBusy && Kind == TEXT("wheel"))
	{
		DrawTimer -= DT;
		DrawTick -= DT;
		if (DrawTick <= 0.f)
		{
			DrawTick = FMath::Lerp(0.05f, 0.16f, 1.f - FMath::Clamp(DrawTimer / 0.9f, 0.f, 1.f));
			WheelLit = (WheelLit + 1) % 4;
			RefreshPhone();
		}
		if (DrawTimer <= 0.f)
		{
			bDrawBusy = false;
			WheelLit = DrawSlot;
			ShowPrize(PendingDraw);
		}
	}
}

void ULCHud::SetWorldState(bool bInHome, bool bInPhone, const FString& InNearby, bool bInRunning)
{
	const FString Stamp = FString::Printf(TEXT("%d|%d|%s|%d"), bInHome, bInPhone, *InNearby, bInRunning);
	if (Stamp == WorldStamp) return;
	WorldStamp = Stamp;
	const bool bPlaceChanged = bInHome != bHome;
	bHome = bInHome;
	bPhone = bInPhone;
	Nearby = InNearby;
	bRunning = bInRunning;
	PlaceText->SetText(FText::FromString(bHome ? TEXT("我的出租屋") : TEXT("梧桐里小区")));
	ModeText->SetText(FText::FromString(bPhone ? TEXT("我正拿着手机") : bRunning ? TEXT("奔跑中 · 松开 Shift 慢走") : bHome ? TEXT("我在出租屋里") : TEXT("我在梧桐里小区")));
	static const TMap<FString, FString> TargetNames = {{TEXT("phone"), TEXT("拿起手机")}, {TEXT("exit"), TEXT("打开家门")}, {TEXT("home"), TEXT("回家")},
		{TEXT("bed"), TEXT("躺下休息")}, {TEXT("shop"), TEXT("找李老板")}, {TEXT("board"), TEXT("看公告栏")},
		{TEXT("neighbor1"), TEXT("敲王阿姨家的门")}, {TEXT("neighbor2"), TEXT("敲小陈家的门")}, {TEXT("neighbor3"), TEXT("敲周叔家的门")}};
	const FString* Name = TargetNames.Find(Nearby);
	InteractBox->SetVisibility(!bPhone && Name ? ESlateVisibility::HitTestInvisible : ESlateVisibility::Collapsed);
	if (Name) InteractText->SetText(FText::FromString(*Name));
	Crosshair->SetVisibility(bPhone ? ESlateVisibility::Collapsed : ESlateVisibility::HitTestInvisible);
	HintBar->SetVisibility(bPhone ? ESlateVisibility::Collapsed : ESlateVisibility::Visible);
	if (bPlaceChanged || Choices.Num() == 0) RefreshDestinations();
}

void ULCHud::RefreshDestinations()
{
	if (!Destinations) return;
	const FBuilder Bd = B();
	Destinations->ClearChildren();
	Choices.Reset();
	if (bHome) Choices = {{TEXT("exit"), TEXT("出门找邻居")}, {TEXT("phone"), TEXT("去茶几旁")}, {TEXT("bed"), TEXT("去床边")}};
	else Choices = {{TEXT("neighbor1"), TEXT("101 王阿姨")}, {TEXT("neighbor2"), TEXT("102 小陈")}, {TEXT("neighbor3"), TEXT("103 周叔")},
		{TEXT("shop"), TEXT("邻里便利店")}, {TEXT("board"), TEXT("公告栏")}, {TEXT("home"), TEXT("回家")}};
	int32 Claimable = 0;
	for (const FLCQuestView& Q : State.Quests) Claimable += Q.bDone && !Q.bClaimed ? 1 : 0;
	for (int32 i = 0; i < Choices.Num(); ++i)
	{
		const FString Id = Choices[i].Key;
		FString Detail;
		if (Id == TEXT("shop")) Detail = FString::Printf(TEXT("跑腿剩 %d 趟"), State.ErrandsLeft);
		else if (Id == TEXT("board")) Detail = Claimable ? FString::Printf(TEXT("%d 项奖励待领"), Claimable) : TEXT("今日任务");
		else if (const FString* Who = DoorToNeighbor.Find(Id))
		{
			if (const FLCNeighborView* N = State.Neighbor(*Who))
			{
				Detail = N->bPendingGift ? TEXT("等你带曲奇") : N->bGiftReturnAvailable ? TEXT("可携礼回访") : N->bGiftReturnUsed ? TEXT("今日已回访") :
					N->bUsed ? TEXT("今日已拜访") : N->bReferred ? TEXT("阿姨已介绍") : N->FamiliarityLabel;
			}
		}
		UHorizontalBox* R = Bd.HBox();
		FBuilder::AddH(R, Bd.Box(Bd.Text(FString::FromInt(i + 1), 12, Ink, true, false), FLinearColor(1, 1, 1, 0.85f), 5, FMargin(6, 1)), FMargin(0, 0, 8, 0));
		FBuilder::AddH(R, Bd.Text(Choices[i].Value, 14, White, true, false), FMargin(0, 0, 8, 0));
		if (!Detail.IsEmpty()) FBuilder::AddH(R, Bd.Text(Detail, 12, Gold, false, false), FMargin(0));
		FBuilder::Add(Destinations, R, FMargin(0, 0, 0, 5));
	}
}

FString ULCHud::DestinationForKey(int32 Index) const
{
	return Choices.IsValidIndex(Index) ? Choices[Index].Key : FString();
}

void ULCHud::ShowPhone(bool bShow)
{
	bPhone = bShow;
	if (PhoneRoot) PhoneRoot->SetVisibility(bShow ? ESlateVisibility::Visible : ESlateVisibility::Collapsed);
	if (bShow) RefreshPhone();
}

// ---------------------------------------------------------------- phone

void ULCHud::NavigatePhone(const FString& InPage)
{
	Page = InPage;
	Feedback.Reset();
	bMissed = false;
	LastDraw.Reset();
	Revealed = -1;
	bDrawBusy = false;
	RefreshPhone();
	if (PhoneView) PhoneView->SetScrollOffset(0);
}

void ULCHud::RefreshPhone()
{
	if (!PhoneView || !bHaveState) return;
	PhoneTitle->SetText(FText::FromString(PageTitle(Page)));
	PhoneBack->SetVisibility(Page == TEXT("home") ? ESlateVisibility::Collapsed : ESlateVisibility::Visible);
	PhoneView->ClearChildren();
	Countdown = nullptr;
	const FBuilder Bd = B();
	if (Page != TEXT("home"))
	{
		UHorizontalBox* Mini = Bd.HBox();
		FBuilder::AddH(Mini, Bd.Text(TEXT("提现进度"), 13, Muted, false, false), FMargin(0), true);
		FBuilder::AddH(Mini, Bd.Text(Pct(State.Progress) + TEXT("%"), 15, Red, true, false), FMargin(0));
		UWidget* W = Bd.Box(Mini, RedSoft, 12, FMargin(12, 8));
		PhoneView->AddChild(W);
		PhoneView->AddChild(Bd.Spacer(10));
	}
	UWidget* Content = Page == TEXT("home") ? PageHome() : Page == TEXT("draw") ? PageDraw() : Page == TEXT("shop") ? PageShop() :
		Page == TEXT("inventory") ? PageBag() : Page == TEXT("grow") ? PageGrow() : PageSocial(Page == TEXT("share"));
	PhoneView->AddChild(Content);
}

UWidget* ULCHud::Outcome(const FString& Text, bool bMiss)
{
	return B().Text(Text, 13, bMiss ? Muted : Green, false, true);
}

UWidget* ULCHud::Row(UWidget* Icon, const FString& Title, const FString& Sub, const FString& Small, UWidget* Action)
{
	const FBuilder Bd = B();
	UHorizontalBox* H = Bd.HBox();
	if (Icon) FBuilder::AddH(H, Icon, FMargin(0, 0, 10, 0));
	UVerticalBox* V = Bd.VBox();
	FBuilder::Add(V, Bd.Text(Title, 15, Ink, true), FMargin(0));
	if (!Sub.IsEmpty()) FBuilder::Add(V, Bd.Text(Sub, 12, Muted), FMargin(0, 2, 0, 0));
	if (!Small.IsEmpty()) FBuilder::Add(V, Bd.Text(Small, 11, Red), FMargin(0, 2, 0, 0));
	FBuilder::AddH(H, V, FMargin(0, 0, 8, 0), true);
	if (Action) FBuilder::AddH(H, Action, FMargin(0));
	return Bd.Box(H, Card, 14, FMargin(12, 10));
}

UWidget* ULCHud::QuestRows(bool bFromBoard)
{
	const FBuilder Bd = B();
	UVerticalBox* V = Bd.VBox();
	for (const FLCQuestView& Q : State.Quests)
	{
		UVerticalBox* T = Bd.VBox();
		FBuilder::Add(T, Bd.Text(Q.Text, 14, Ink, true), FMargin(0, 0, 0, 4));
		FBuilder::Add(T, Bd.Bar(Q.Goal ? Q.Progress / (float)Q.Goal : 0.f, Q.bDone ? Green : Red, 6), FMargin(0));
		const FString Label = Q.bClaimed ? TEXT("已领") : Q.bDone ? TEXT("领 ") + Q.Reward : FString::Printf(TEXT("%d/%d"), Q.Progress, Q.Goal);
		const int32 Index = Q.Index;
		ULCButton* Btn = Bd.Button(Label, [this, Index, bFromBoard]()
		{
			DoAct(Game()->ClaimQuest(Index));
			if (bFromBoard) OpenBoard();
		}, Red, White, Q.bDone && !Q.bClaimed, 12);
		UHorizontalBox* H = Bd.HBox();
		FBuilder::AddH(H, T, FMargin(0, 0, 10, 0), true);
		FBuilder::AddH(H, Btn, FMargin(0));
		FBuilder::Add(V, Bd.Box(H, Card, 12, FMargin(12, 9)), FMargin(0, 0, 0, 6));
	}
	return V;
}

UWidget* ULCHud::PageHome()
{
	const FBuilder Bd = B();
	UVerticalBox* V = Bd.VBox();
	// Campaign card.
	{
		UHorizontalBox* H = Bd.HBox();
		UVerticalBox* T = Bd.VBox();
		FBuilder::Add(T, Bd.Text(TEXT("百元现金红包"), 15, FLinearColor(1, 0.93f, 0.85f), true), FMargin(0));
		FBuilder::Add(T, Bd.Text(TEXT("¥100.00"), 34, White, true, false), FMargin(0, 2, 0, 0));
		FBuilder::Add(T, Bd.Text(TEXT("活动达标即可领取"), 12, FLinearColor(1, 0.9f, 0.85f)), FMargin(0));
		FBuilder::AddH(H, T, FMargin(0), true);
		FBuilder::AddH(H, Bd.Image(Tex(TEXT("T_campaign")), 96, 96), FMargin(0));
		FBuilder::Add(V, Bd.Box(H, Red, 18, FMargin(18, 14)), FMargin(0, 0, 0, 10));
	}
	// Progress card.
	{
		UVerticalBox* P = Bd.VBox();
		UHorizontalBox* L = Bd.HBox();
		FBuilder::AddH(L, Bd.Text(TEXT("提现进度"), 14, Muted, false, false), FMargin(0), true);
		FBuilder::AddH(L, Bd.Text(Pct(State.Progress) + TEXT("%"), 22, Red, true, false), FMargin(0));
		FBuilder::Add(P, L, FMargin(0, 0, 0, 6));
		FBuilder::Add(P, Bd.Bar(State.Progress / 100.f, Red, 10), FMargin(0, 0, 0, 6));
		FString Tip;
		if (State.bPaid) Tip = TEXT("游戏红包已存入钱包。");
		else if (State.bReady) Tip = TEXT("进度已满，点击领取红包。");
		else
		{
			const FString Tips[] = {TEXT("新人福利 · 前三抽可推进到约 36%"), TEXT("好友接力 · 每次助力的涨幅开始变小"), TEXT("提现冲刺 · 留意小数点后的变化"),
				TEXT("最后一步 · 剩余 ") + Pct(100 - State.Progress) + TEXT("%")};
			Tip = Tips[FMath::Clamp(State.Phase, 0, 3)];
		}
		FBuilder::Add(P, Bd.Text(Tip, 12, Muted), FMargin(0));
		FBuilder::Add(V, Bd.Box(P, Card, 16, FMargin(14, 12)), FMargin(0, 0, 0, 10));
	}
	if (State.bReady || State.bPaid)
	{
		FBuilder::Add(V, Bd.Box(Bd.Text(State.bPaid ? TEXT("百元红包已到账") : TEXT("提现审核通过"), 18, Red, true), RedSoft, 14, FMargin(14, 12)), FMargin(0, 0, 0, 8));
		const bool bPaid = State.bPaid;
		FBuilder::Add(V, Bd.Button(bPaid ? TEXT("再开一轮活动") : TEXT("领取 ¥100.00"), [this, bPaid]()
		{
			if (bPaid) { DoAct(Game()->NewRound()); NavigatePhone(TEXT("home")); }
			else DoAct(Game()->Claim());
		}, Red, White, true, 17), FMargin(0, 0, 0, 10));
	}
	else
	{
		UHorizontalBox* Head = Bd.HBox();
		FBuilder::AddH(Head, Bd.Text(TEXT("助力任务"), 16, Ink, true, false), FMargin(0), true);
		FBuilder::AddH(Head, Bd.Text(FString::Printf(TEXT("第 %d 轮活动"), State.Round), 12, Muted, false, false), FMargin(0));
		FBuilder::Add(V, Head, FMargin(0, 0, 0, 8));
		UUniformGridPanel* Grid = WidgetTree->ConstructWidget<UUniformGridPanel>();
		Grid->SetSlotPadding(FMargin(4));
		const TCHAR* Tiles[][4] = {{TEXT("draw"), TEXT("T_wheel-icon"), TEXT("幸运抽奖"), TEXT("转盘 / 抽卡")}, {TEXT("share"), TEXT("T_share-icon"), TEXT("转发链接"), TEXT("发给游戏群聊")},
			{TEXT("invite"), TEXT("T_invite-icon"), TEXT("邀请新客"), TEXT("邀请好友注册")}, {TEXT("shop"), TEXT("T_bag-icon"), TEXT("购物返现"), TEXT("下单得道具")}};
		for (int32 i = 0; i < 4; ++i)
		{
			const FString Id = Tiles[i][0];
			UHorizontalBox* T = Bd.HBox();
			FBuilder::AddH(T, Bd.Image(Tex(Tiles[i][1]), 34, 34), FMargin(0, 0, 8, 0));
			UVerticalBox* TV = Bd.VBox();
			FBuilder::Add(TV, Bd.Text(Tiles[i][2], 14, Ink, true, false), FMargin(0));
			FBuilder::Add(TV, Bd.Text(Tiles[i][3], 11, Muted, false, false), FMargin(0));
			FBuilder::AddH(T, TV, FMargin(0), true);
			UBorder* Pad = Bd.Box(T, FLinearColor::Transparent, 0, FMargin(10, 10));
			UUniformGridSlot* S = Grid->AddChildToUniformGrid(Bd.ButtonWith(Pad, [this, Id]() { NavigatePhone(Id); }, Card, true, 14), i / 2, i % 2);
			S->SetHorizontalAlignment(HAlign_Fill);
			S->SetVerticalAlignment(VAlign_Fill);
		}
		FBuilder::Add(V, Grid, FMargin(-4, 0, -4, 6));
		FBuilder::Add(V, Bd.Text(FString::Printf(TEXT("免费抽奖剩余 %d / %d 次"), State.Spins, State.SpinCap), 13, Muted), FMargin(0, 0, 0, 10));
	}
	// Today's quests.
	int32 Done = 0;
	for (const FLCQuestView& Q : State.Quests) Done += Q.bClaimed ? 1 : 0;
	UHorizontalBox* QH = Bd.HBox();
	FBuilder::AddH(QH, Bd.Text(TEXT("今日任务"), 16, Ink, true, false), FMargin(0), true);
	FBuilder::AddH(QH, Bd.Text(FString::Printf(TEXT("%d / %d 已领 · 与公告栏同步"), Done, State.Quests.Num()), 11, Muted, false, false), FMargin(0));
	FBuilder::Add(V, QH, FMargin(0, 4, 0, 8));
	FBuilder::Add(V, QuestRows(false), FMargin(0));
	return V;
}

UWidget* ULCHud::PageDraw()
{
	const FBuilder Bd = B();
	UVerticalBox* V = Bd.VBox();
	const bool bDisabled = bDrawBusy || !State.Spins || State.bReady || State.bPaid;
	FBuilder::Add(V, Bd.Text(Kind == TEXT("wheel") ? TEXT("幸运大转盘") : TEXT("翻一张好运牌"), 17, Ink, true), FMargin(0, 0, 0, 2));
	FBuilder::Add(V, Bd.Text(FString::Printf(TEXT("两种玩法共享抽奖次数，每 %d 秒恢复一次。"), State.RefillSec), 12, Muted), FMargin(0, 0, 0, 10));
	UHorizontalBox* Sel = Bd.HBox();
	for (const TCHAR* K : {TEXT("wheel"), TEXT("card")})
	{
		const FString Id = K;
		const bool bSel = Kind == Id;
		FBuilder::AddH(Sel, Bd.Button(Id == TEXT("wheel") ? TEXT("转盘") : TEXT("抽卡"), [this, Id]()
		{
			if (bDrawBusy) return;
			Kind = Id; Revealed = -1; LastDraw.Reset(); WheelLit = -1; RefreshPhone();
		}, bSel ? Ink : Line, bSel ? White : Ink, true, 13), FMargin(0, 0, 6, 0), true);
	}
	FBuilder::Add(V, Sel, FMargin(0, 0, 0, 12));
	if (Kind == TEXT("wheel"))
	{
		UUniformGridPanel* G = WidgetTree->ConstructWidget<UUniformGridPanel>();
		G->SetSlotPadding(FMargin(4));
		const TCHAR* Labels[] = {TEXT("福袋"), TEXT("金元宝"), TEXT("好彩头"), TEXT("幸运星")};
		for (int32 i = 0; i < 4; ++i)
		{
			const bool bLit = WheelLit == i;
			UTextBlock* T = Bd.Text(Labels[i], 17, bLit ? Ink : White, true, false);
			T->SetJustification(ETextJustify::Center);
			UBorder* Cell = Bd.Box(T, bLit ? Gold : (i % 2 ? FLinearColor::FromSRGBColor(FColor(0xc9, 0x2a, 0x24)) : Red), 16, FMargin(10, 26));
			if (UBorderSlot* BS = Cast<UBorderSlot>(T->Slot)) { BS->SetHorizontalAlignment(HAlign_Center); BS->SetVerticalAlignment(VAlign_Center); }
			UUniformGridSlot* GS = G->AddChildToUniformGrid(Cell, i / 2, i % 2);
			GS->SetHorizontalAlignment(HAlign_Fill);
			GS->SetVerticalAlignment(VAlign_Fill);
		}
		FBuilder::Add(V, Bd.Box(G, FLinearColor::FromSRGBColor(FColor(0x8f, 0x1d, 0x18)), 22, FMargin(8)), FMargin(0, 0, 0, 12));
		FBuilder::Add(V, Bd.Button(bDrawBusy ? TEXT("转动中…") : TEXT("转动一次"), [this]() { Spin(-1); }, Red, White, !bDisabled, 17), FMargin(0, 0, 0, 8));
	}
	else
	{
		UHorizontalBox* Cards = Bd.HBox();
		for (int32 i = 0; i < 3; ++i)
		{
			const bool bOpen = Revealed == i;
			UVerticalBox* C = Bd.VBox();
			UTextBlock* Face = Bd.Text(bOpen ? (LastDraw.IsEmpty() ? TEXT("?") : TEXT("★")) : TEXT("福"), 30, bOpen ? Red : Gold, true, false);
			Face->SetJustification(ETextJustify::Center);
			FBuilder::Add(C, Face, FMargin(0, 26));
			UBorder* Pad = Bd.Box(C, FLinearColor::Transparent, 0, FMargin(6));
			FBuilder::AddH(Cards, Bd.ButtonWith(Pad, [this, i]() { Spin(i); }, bOpen ? Paper : Red, !bDisabled, 14), FMargin(4, 0), true);
		}
		FBuilder::Add(V, Cards, FMargin(0, 0, 0, 12));
	}
	UHorizontalBox* Tip = Bd.HBox();
	FBuilder::AddH(Tip, Bd.Text(FString::Printf(TEXT("剩余 %d / %d 次 "), State.Spins, State.SpinCap), 13, Muted, false, false), FMargin(0));
	Countdown = Bd.Text(State.Spins < State.SpinCap ? FString::Printf(TEXT("· %d 秒后补充"), State.SpinWait) : FString(), 13, Muted, false, false);
	FBuilder::AddH(Tip, Countdown, FMargin(0));
	FBuilder::Add(V, Tip, FMargin(0, 0, 0, 6));
	FBuilder::Add(V, Outcome(LastDraw), FMargin(0));
	return V;
}

void ULCHud::Spin(int32 CardIndex)
{
	if (bDrawBusy) return;
	const FLCResult R = Game()->Draw(Kind);
	if (!R.bOk) { DoAct(R); return; }
	if (Kind == TEXT("card"))
	{
		Revealed = CardIndex;
		ShowPrize(R);
		return;
	}
	bDrawBusy = true;
	PendingDraw = R;
	DrawSlot = R.Slot;
	DrawTimer = 0.86f;
	DrawTick = 0.f;
	RefreshPhone();
}

void ULCHud::ShowPrize(const FLCResult& R)
{
	LastDraw = R.Text;
	State = Game()->GetView();
	if (State.bReady) { NavigatePhone(TEXT("home")); Toast(TEXT("进度已满！可以领取游戏红包了。")); }
	else RefreshPhone();
	Beep(true);
	Celebrate(R);
}

UWidget* ULCHud::PageSocial(bool bShare)
{
	const FBuilder Bd = B();
	UVerticalBox* V = Bd.VBox();
	const TArray<FLCTargetView>& List = bShare ? State.Groups : State.Contacts;
	const TCHAR* ShareDetails[] = {TEXT("亲戚们正在聊晚饭"), TEXT("同事互帮互点"), TEXT("晚上一起开黑的朋友")};
	const TCHAR* InviteDetails[] = {TEXT("刚换新手机的朋友"), TEXT("刚搬来的同事"), TEXT("还没参加过活动的老同学")};
	FBuilder::Add(V, Bd.Text(bShare ? TEXT("选择要转发的群聊") : TEXT("邀请一位新用户"), 17, Ink, true), FMargin(0, 0, 0, 2));
	FBuilder::Add(V, Bd.Text(FString(bShare ? TEXT("群友回应后随机增加进度，每次最多 3 个百分点。") : TEXT("新用户接受邀请后获得助力，也有人会婉拒。")) + TEXT(" 落空可隔天再试。"), 12, Muted), FMargin(0, 0, 0, 10));
	for (int32 i = 0; i < List.Num(); ++i)
	{
		const FLCTargetView& T = List[i];
		const FString Label = T.bUsed ? TEXT("已助力") : T.bAttempted ? TEXT("明天再试") : bShare ? TEXT("转发") : TEXT("邀请");
		const FString Id = T.Id;
		ULCButton* Btn = Bd.Button(Label, [this, bShare, Id]()
		{
			const FLCResult R = bShare ? Game()->Share(Id) : Game()->Invite(Id);
			DoAct(R);
			if (Game()->GetView().bReady) NavigatePhone(TEXT("home"));
			Celebrate(R);
		}, Red, White, T.bAvailable, 13);
		FBuilder::Add(V, Row(Bd.Image(Tex(bShare ? TEXT("T_share-icon") : TEXT("T_invite-icon")), 32, 32), T.Name, i < 3 ? (bShare ? ShareDetails[i] : InviteDetails[i]) : TEXT(""),
			FString::Printf(TEXT("回应机会 %d%%"), T.Chance), Btn), FMargin(0, 0, 0, 6));
	}
	FBuilder::Add(V, Outcome(Feedback, bMissed), FMargin(0, 6, 0, 0));
	return V;
}

UWidget* ULCHud::PageShop()
{
	const FBuilder Bd = B();
	UVerticalBox* V = Bd.VBox();
	FBuilder::Add(V, Bd.Text(TEXT("买点日用品"), 17, Ink, true), FMargin(0, 0, 0, 2));
	FBuilder::Add(V, Bd.Text(FString::Printf(TEXT("每单返现 %s–%s，并附送一件助力道具。"), *Money(State.CashbackMin), *Money(State.CashbackMax)), 12, Muted), FMargin(0, 0, 0, 10));
	for (const FLCProductView& P : State.Products)
	{
		const FString Id = P.Id;
		const FLCItemInfo* I = Items().Find(P.Item);
		ULCButton* Btn = Bd.Button(Money(P.Price), [this, Id]() { Order(Id); }, Red, White, !(State.bPaid || State.bReady), 13);
		FBuilder::Add(V, Row(Bd.Image(Tex(TEXT("T_") + P.Id), 34, 34), P.Name, FString(TEXT("赠 ")) + (I ? I->Name : TEXT("")) + TEXT(" ×1"), I ? I->Desc : TEXT(""), Btn), FMargin(0, 0, 0, 6));
	}
	FBuilder::Add(V, Outcome(Feedback), FMargin(0, 6, 0, 8));
	FBuilder::Add(V, Bd.Button(TEXT("查看我的背包"), [this]() { NavigatePhone(TEXT("inventory")); }, Line, Ink, true, 13), FMargin(0));
	return V;
}

UWidget* ULCHud::PageBag()
{
	const FBuilder Bd = B();
	UVerticalBox* V = Bd.VBox();
	FBuilder::Add(V, Bd.Text(TEXT("随身道具"), 17, Ink, true), FMargin(0, 0, 0, 2));
	FBuilder::Add(V, Bd.Text(TEXT("道具可通过返现商城获得。"), 12, Muted), FMargin(0, 0, 0, 10));
	for (const TCHAR* Id : ItemOrder)
	{
		const FLCItemInfo& I = Items()[Id];
		const bool bArmed = (FString(Id) == TEXT("gift") && State.bGiftArmed) || (FString(Id) == TEXT("boost") && State.bBoostArmed);
		const int32 Count = State.Inv(Id);
		const FString ItemId = Id;
		ULCButton* Btn = Bd.Button(bArmed ? TEXT("已装备") : TEXT("使用"), [this, ItemId]() { DoAct(Game()->Use(ItemId)); }, Red, White,
			Count && !bArmed && !State.bPaid && !State.bReady, 13);
		FBuilder::Add(V, Row(Bd.Image(Tex(I.Icon), 34, 34), FString::Printf(TEXT("%s ×%d"), I.Name, Count), I.Desc, TEXT(""), Btn), FMargin(0, 0, 0, 6));
	}
	FBuilder::Add(V, Outcome(Feedback), FMargin(0, 6, 0, 0));
	return V;
}

UWidget* ULCHud::PageGrow()
{
	const FBuilder Bd = B();
	UVerticalBox* V = Bd.VBox();
	FBuilder::Add(V, Bd.Text(TEXT("永久成长"), 17, Ink, true), FMargin(0, 0, 0, 2));
	FBuilder::Add(V, Bd.Text(TEXT("用钱包里的钱升级，效果在之后每一轮都保留：领红包 → 升级 → 更快拿下一个红包。"), 12, Muted), FMargin(0, 0, 0, 10));
	UHorizontalBox* Stats = Bd.HBox();
	auto Stat = [&](const FString& L, const FString& Val)
	{
		UVerticalBox* S = Bd.VBox();
		FBuilder::Add(S, Bd.Text(L, 11, Muted, false, false), FMargin(0));
		FBuilder::Add(S, Bd.Text(Val, 15, Ink, true, false), FMargin(0));
		FBuilder::AddH(Stats, Bd.Box(S, Card, 12, FMargin(10, 8)), FMargin(0, 0, 6, 0), true);
	};
	Stat(TEXT("已领红包"), Money(State.RewardTotal));
	Stat(TEXT("每日分红"), Money(State.StakeIncome));
	Stat(TEXT("助力加成"), FString::Printf(TEXT("+%d%%"), State.PowerBonus));
	FBuilder::Add(V, Stats, FMargin(0, 0, 0, 10));
	static const TMap<FString, FString> Icons = {{TEXT("spin"), TEXT("T_wheel-icon")}, {TEXT("refill"), TEXT("T_coin")}, {TEXT("network"), TEXT("T_share-icon")}, {TEXT("charm"), TEXT("T_hand")},
		{TEXT("power"), TEXT("T_invite-icon")}, {TEXT("cashback"), TEXT("T_envelope")}, {TEXT("errand"), TEXT("T_bag-icon")}, {TEXT("stake"), TEXT("T_cookies")}};
	for (const FLCUpgradeView& U : State.Upgrades)
	{
		FString Pips;
		for (int32 i = 0; i < U.Max; ++i) Pips += i < U.Level ? TEXT("●") : TEXT("○");
		const FString Id = U.Id;
		ULCButton* Btn = Bd.Button(U.Cost < 0 ? TEXT("已满级") : Money(U.Cost), [this, Id]() { DoAct(Game()->Upgrade(Id)); }, Red, White, U.Cost >= 0 && State.Wallet >= U.Cost, 13);
		FBuilder::Add(V, Row(Bd.Image(Tex(Icons.FindRef(U.Id)), 32, 32), FString::Printf(TEXT("%s  Lv.%d"), *U.Name, U.Level), U.Desc, Pips, Btn), FMargin(0, 0, 0, 6));
	}
	FBuilder::Add(V, Outcome(Feedback), FMargin(0, 6, 0, 0));
	return V;
}

void ULCHud::DoAct(const FLCResult& R)
{
	Feedback = R.Text;
	bMissed = R.Outcome == TEXT("declined");
	Beep(R.bOk && !bMissed);
	Toast(R.Text);
	if (ULastCutGame* G = Game()) State = G->GetView();
	RefreshPhone();
	RefreshDestinations();
}

void ULCHud::Celebrate(const FLCResult& R)
{
	if (R.bOk && R.Delta > 0) Toast(FString::Printf(TEXT("提现进度 +%s%%，现在 %s%%"), *Pct(R.Delta), *Pct(R.Progress)), TEXT("进度"));
}

void ULCHud::Beep(bool bSuccess)
{
	if (PC) PC->PlayTone(bSuccess);
}

int32 ULCHud::ShopMax(const FLCProductView& P) const
{
	return (int32)FMath::Max<int64>(0, FMath::Min<int64>(99, State.Wallet / P.Price));
}

UWidget* ULCHud::BuyPanel(const FLCProductView& P, TFunction<void()> OnCancel, TFunction<void(const FLCResult&, int32)> OnBought)
{
	const FBuilder Bd = B();
	const int32 Max = ShopMax(P);
	ShopQty = FMath::Clamp(ShopQty, 1, FMath::Max(1, Max));
	const FLCItemInfo* I = Items().Find(P.Item);
	UVerticalBox* V = Bd.VBox();
	UHorizontalBox* Head = Bd.HBox();
	FBuilder::AddH(Head, Bd.Image(Tex(TEXT("T_") + P.Id), 40, 40), FMargin(0, 0, 10, 0));
	UVerticalBox* Info = Bd.VBox();
	FBuilder::Add(Info, Bd.Text(P.Name, 16, Ink, true), FMargin(0));
	FBuilder::Add(Info, Bd.Text(FString::Printf(TEXT("单价 %s · 每件送 %s ×1"), *Money(P.Price), I ? I->Name : TEXT("")), 12, Muted), FMargin(0));
	FBuilder::AddH(Head, Info, FMargin(0), true);
	FBuilder::Add(V, Head, FMargin(0, 0, 0, 10));

	UHorizontalBox* QtyRow = Bd.HBox();
	UTextBlock* Sum = Bd.Text(TEXT(""), 13, Ink);
	ULCButton* Confirm = nullptr;
	QtyInput = WidgetTree->ConstructWidget<UEditableTextBox>();
	QtyInput->SetText(FText::AsNumber(ShopQty));
	QtyInput->WidgetStyle.SetFont(Font(16, true));
	TWeakObjectPtr<UTextBlock> WeakSum = Sum;
	const int64 Price = P.Price, CMin = State.CashbackMin, CMax = State.CashbackMax, Wallet = State.Wallet;
	auto Show = [WeakSum, Price, CMin, CMax, Wallet, Max](int32 N)
	{
		if (!WeakSum.IsValid()) return;
		WeakSum->SetText(FText::FromString(FString::Printf(TEXT("合计 %s　返现 %s–%s · 钱包 %s · 最多 %d 件"),
			*Money(Price * N), *Money(CMin * N), *Money(CMax * N), *Money(Wallet), Max)));
	};
	auto Read = [this, Max]() -> int32
	{
		const FString T = QtyInput ? QtyInput->GetText().ToString().TrimStartAndEnd() : FString();
		const int32 N = T.IsNumeric() ? FCString::Atoi(*T) : ShopQty;
		return FMath::Clamp(N, 1, FMath::Max(1, Max));
	};
	auto Set = [this, Show, Max](int32 N)
	{
		ShopQty = FMath::Clamp(N, 1, FMath::Max(1, Max));
		if (QtyInput) QtyInput->SetText(FText::AsNumber(ShopQty));
		Show(ShopQty);
	};
	FBuilder::AddH(QtyRow, Bd.Button(TEXT("−"), [Set, Read]() { Set(Read() - 1); }, Line, Ink, true, 16), FMargin(0, 0, 6, 0));
	USizeBox* QS = WidgetTree->ConstructWidget<USizeBox>();
	QS->SetWidthOverride(80);
	QS->SetContent(QtyInput);
	FBuilder::AddH(QtyRow, QS, FMargin(0, 0, 6, 0));
	FBuilder::AddH(QtyRow, Bd.Button(TEXT("+"), [Set, Read]() { Set(Read() + 1); }, Line, Ink, true, 16), FMargin(0, 0, 10, 0));
	FBuilder::Add(V, QtyRow, FMargin(0, 0, 0, 8));
	FBuilder::Add(V, Sum, FMargin(0, 0, 0, 10));
	Show(ShopQty);

	UHorizontalBox* Actions = Bd.HBox();
	FBuilder::AddH(Actions, Bd.Button(TEXT("取消"), [OnCancel]() { OnCancel(); }, Line, Ink, true, 14), FMargin(0, 0, 8, 0), true);
	const FString Id = P.Id;
	FBuilder::AddH(Actions, Bd.Button(TEXT("确认购买"), [this, Id, Read, OnBought]()
	{
		const int32 N = Read();
		ShopQty = N;
		OnBought(Game()->Buy(Id, N), N);
	}, Red, White, Max > 0, 14), FMargin(0), true);
	FBuilder::Add(V, Actions, FMargin(0));
	return Bd.Box(V, Card, 14, FMargin(14, 12));
}

void ULCHud::Order(const FString& Id)
{
	const FLCProductView* P = State.Products.FindByPredicate([&](const FLCProductView& X) { return X.Id == Id; });
	if (!P) return;
	const FBuilder Bd = B();
	OpenModal(TEXT("确认游戏订单"), TEXT("order"));
	const FLCItemInfo* I = Items().Find(P->Item);
	FBuilder::Add(ModalBody, Bd.Text(FString::Printf(TEXT("每件赠送%s，每件随机返现 %s–%s 到游戏钱包。"), I ? I->Name : TEXT(""), *Money(State.CashbackMin), *Money(State.CashbackMax)), 14, Ink), FMargin(0, 0, 0, 10));
	if (State.Wallet < P->Price)
	{
		FBuilder::Add(ModalBody, Bd.Text(FString::Printf(TEXT("当前钱包 %s，不够买 1 件%s。"), *Money(State.Wallet), *P->Name), 14, Ink), FMargin(0, 0, 0, 10));
		UHorizontalBox* A = DialogActions();
		FBuilder::AddH(A, Bd.Button(TEXT("知道了"), [this]() { CloseModal(); }, Line, Ink), FMargin(0));
		return;
	}
	ShopQty = 1;
	FBuilder::Add(ModalBody, BuyPanel(*P, [this]() { CloseModal(); }, [this](const FLCResult& R, int32) { CloseModal(); DoAct(R); }), FMargin(0));
}

// ---------------------------------------------------------------- dialogs

void ULCHud::OpenModal(const FString& Title, const FString& InKind)
{
	ModalKind = InKind;
	bModal = true;
	ModalTitle->SetText(FText::FromString(Title));
	ModalBody->ClearChildren();
	ModalRoot->SetVisibility(ESlateVisibility::Visible);
	ApplyInputMode();
}

void ULCHud::CloseModal()
{
	if (bTutorial)
	{
		bTutorial = false;
		if (ULastCutGame* G = Game()) { if (G->Settings()) { G->Settings()->bTutorialDone = true; G->SaveSettings(); } }
	}
	bModal = false;
	ModalKind.Reset();
	QtyInput = nullptr;
	ModalRoot->SetVisibility(ESlateVisibility::Collapsed);
	ApplyInputMode();
}

UHorizontalBox* ULCHud::DialogActions()
{
	UHorizontalBox* H = B().HBox();
	UVerticalBoxSlot* S = ModalBody->AddChildToVerticalBox(H);
	S->SetPadding(FMargin(0, 12, 0, 0));
	S->SetHorizontalAlignment(HAlign_Right);
	return H;
}

UWidget* ULCHud::NeighborCard(const FString& Id, const FString& Speech, const FString& Relation)
{
	const FBuilder Bd = B();
	const FVisitLines* L = Visits().Find(Id);
	UHorizontalBox* H = Bd.HBox();
	FBuilder::AddH(H, Bd.Box(Bd.Image(Tex(Id == TEXT("boss") ? TEXT("T_boss") : TEXT("T_") + Id), 76, 76), FLinearColor::FromSRGBColor(FColor(0xf3, 0xe7, 0xd7)), 38, FMargin(4)), FMargin(0, 0, 14, 0));
	UVerticalBox* V = Bd.VBox();
	FBuilder::Add(V, Bd.Text(Id == TEXT("boss") ? TEXT("邻里便利店 · 李老板") : FString::Printf(TEXT("%s 室 · %s"), L ? L->Room : TEXT(""), *Relation), 12, Muted, false, false), FMargin(0, 0, 0, 4));
	FBuilder::Add(V, Bd.Text(Speech, 16, Ink, false, true), FMargin(0));
	FBuilder::AddH(H, V, FMargin(0), true);
	return Bd.Box(H, Card, 16, FMargin(14, 12));
}

void ULCHud::OpenNeighbor(const FString& Door, const FString& LatestReply)
{
	const FString* IdPtr = DoorToNeighbor.Find(Door);
	if (!IdPtr || !Game()) return;
	const FString Id = *IdPtr;
	State = Game()->GetView();
	const FLCNeighborView* N = State.Neighbor(Id);
	const FVisitLines* Profile = Visits().Find(Id);
	if (!N || !Profile) return;
	const FBuilder Bd = B();
	const int32 Gifts = State.Inv(TEXT("gift")) + (State.bGiftArmed ? 1 : 0);
	const bool bEnded = State.bReady || State.bPaid;
	const FString Past = N->bGiftReturnUsed ? TEXT("今天又跑了一趟，你也辛苦了。明天见。") : N->FirstOutcome == TEXT("declined") ? TEXT("又见面啦。是有什么事吗？") : TEXT("又来啦？进来坐坐。");
	const FString Greeting = bEnded ? TEXT("红包已经凑齐啦，快回家看看。") : N->bUsed ? Past : N->bReferred ? TEXT("王阿姨刚才提起你了。进来吧，找我有什么事？") : FString(Profile->Opening);
	OpenModal(N->Name + TEXT("家"), TEXT("neighbor"));

	auto Resolve = [this, Id, Door](const FString& Approach)
	{
		const FLCResult R = Game()->Visit(Id, Approach);
		if (!R.bOk) { OpenNeighbor(Door); Toast(R.Text); return; }
		if (R.Outcome == TEXT("requestedGift")) { OpenNeighbor(Door, R.Reply); return; }
		State = Game()->GetView();
		const bool bHelped = R.Outcome == TEXT("helped");
		const FLCNeighborView* After = State.Neighbor(Id);
		const FBuilder Bd2 = B();
		OpenModal(After->Name + TEXT("家"), TEXT("neighbor"));
		FBuilder::Add(ModalBody, NeighborCard(Id, R.Reply, After->FamiliarityLabel), FMargin(0, 0, 0, 10));
		FBuilder::Add(ModalBody, Bd2.Box(Bd2.Text(R.Text, 14, bHelped ? Green : Muted), bHelped ? FLinearColor(0.9f, 0.97f, 0.92f) : Line, 12, FMargin(12, 9)), FMargin(0, 0, 0, 8));
		const FString Follow = After->bGiftReturnAvailable ? TEXT("今天还可带一份曲奇回来，再请对方帮一次。") : After->bGiftReturnUsed ? TEXT("今天的携礼回访已用完。") : TEXT("");
		if (!Follow.IsEmpty()) FBuilder::Add(ModalBody, Bd2.Text(Follow, 12, Muted), FMargin(0));
		UHorizontalBox* A = DialogActions();
		FBuilder::AddH(A, Bd2.Button(bHelped ? TEXT("谢谢，回见") : TEXT("那就改天再聊"), [this]() { CloseModal(); }, Ink, White), FMargin(0));
		Beep(bHelped);
		Toast(R.Text);
		Celebrate(R);
	};

	if (N->bGiftReturnAvailable)
	{
		const FString Request = N->bPendingGift ? (LatestReply.IsEmpty() ? (Id == TEXT("chen") ? TEXT("说好的夜班点心，你带来了吗？") : TEXT("回来啦？刚沏好茶，你带曲奇了吗？")) : LatestReply) : Past;
		const FString Chance = N->bPendingGift ? TEXT("已约好 · 100%") : FString::Printf(TEXT("愿意帮忙 %d%%"), N->GiftReturnChance);
		const FString Copy = N->bPendingGift ? TEXT("按约送来点心，这次一定帮你。") : TEXT("今天还可以送一份曲奇，再请对方帮忙一次。");
		FBuilder::Add(ModalBody, NeighborCard(Id, Request, N->FamiliarityLabel), FMargin(0, 0, 0, 10));
		UHorizontalBox* Offer = Bd.HBox();
		FBuilder::AddH(Offer, Bd.Image(Tex(TEXT("T_cookies")), 40, 40), FMargin(0, 0, 10, 0));
		UVerticalBox* OV = Bd.VBox();
		FBuilder::Add(OV, Bd.Text(TEXT("携礼回访"), 15, Ink, true), FMargin(0));
		FBuilder::Add(OV, Bd.Text(Copy, 13, Muted), FMargin(0));
		FBuilder::Add(OV, Bd.Text(Chance + FString::Printf(TEXT("　持有 %d 份"), Gifts), 13, Red, true), FMargin(0));
		FBuilder::AddH(Offer, OV, FMargin(0), true);
		FBuilder::Add(ModalBody, Bd.Box(Offer, Card, 14, FMargin(12, 10)), FMargin(0));
		UHorizontalBox* A = DialogActions();
		FBuilder::AddH(A, Bd.Button(TEXT("晚点再来"), [this]() { CloseModal(); }, Line, Ink), FMargin(0, 0, 8, 0));
		FBuilder::AddH(A, Bd.Button(Gifts ? TEXT("送出 1 份曲奇") : TEXT("回家买曲奇"), [this, Gifts, Resolve]()
		{
			if (Gifts) { Resolve(TEXT("gift")); return; }
			CloseModal();
			NavigatePhone(TEXT("shop"));
			if (PC) PC->MoveTo(TEXT("phone"));
		}, Ink, White), FMargin(0));
		return;
	}
	FBuilder::Add(ModalBody, NeighborCard(Id, Greeting, N->FamiliarityLabel), FMargin(0, 0, 0, 10));
	if (bEnded || N->bUsed)
	{
		UHorizontalBox* A = DialogActions();
		FBuilder::AddH(A, Bd.Button(TEXT("告辞"), [this]() { CloseModal(); }, Line, Ink), FMargin(0));
		return;
	}
	FBuilder::Add(ModalBody, Bd.Text(TEXT("怎么开口？"), 16, Ink, true), FMargin(0, 4, 0, 8));
	const TCHAR* Approaches[] = {TEXT("direct"), TEXT("chat"), TEXT("gift")};
	const TCHAR* Titles[] = {TEXT("直接开口"), TEXT("先聊两句"), TEXT("送份伴手礼")};
	const TCHAR* Lines[] = {Profile->Direct, Profile->Chat, Profile->Gift};
	for (int32 i = 0; i < 3; ++i)
	{
		const FString Approach = Approaches[i];
		const bool bNoGift = Approach == TEXT("gift") && !Gifts;
		UVerticalBox* O = Bd.VBox();
		UHorizontalBox* Head = Bd.HBox();
		FBuilder::AddH(Head, Bd.Text(Titles[i], 15, Ink, true, false), FMargin(0), true);
		FBuilder::AddH(Head, Bd.Text(FString::Printf(TEXT("%d%% 愿意帮"), N->Chance(Approach)), 13, Red, true, false), FMargin(0));
		FBuilder::Add(O, Head, FMargin(0, 0, 0, 3));
		FBuilder::Add(O, Bd.Text(FString::Printf(TEXT("“%s”"), Lines[i]), 14, Muted), FMargin(0));
		if (Approach == TEXT("gift"))
		{
			FBuilder::Add(O, Bd.Text(bNoGift ? TEXT("缺少伴手礼 · 购买曲奇可得") : FString::Printf(TEXT("送出 1 份 · 持有 %d 份"), Gifts), 12, Gold, true), FMargin(0, 3, 0, 0));
		}
		UBorder* Pad = Bd.Box(O, FLinearColor::Transparent, 0, FMargin(14, 10));
		FBuilder::Add(ModalBody, Bd.ButtonWith(Pad, [Resolve, Approach]() { Resolve(Approach); }, Card, !bNoGift, 14), FMargin(0, 0, 0, 6));
	}
	FBuilder::Add(ModalBody, Bd.Text(TEXT("每人每天可以首访一次，再带一份曲奇回访一次。"), 12, Muted), FMargin(0, 4, 0, 0));
	UHorizontalBox* A = DialogActions();
	FBuilder::AddH(A, Bd.Button(TEXT("告辞"), [this]() { CloseModal(); }, Line, Ink), FMargin(0));
}

void ULCHud::OpenShop(const FString& Latest)
{
	if (!Game()) return;
	State = Game()->GetView();
	const FBuilder Bd = B();
	const bool bEnded = State.bReady || State.bPaid;
	OpenModal(TEXT("邻里便利店"), TEXT("shop"));
	FBuilder::Add(ModalBody, NeighborCard(TEXT("boss"), Latest.IsEmpty() ? (State.ErrandsLeft ? TEXT("来得正好！手上有几趟活儿，帮我跑一趟？现结。") : TEXT("今天的活儿都派完啦，明天早点来。")) : Latest, TEXT("")), FMargin(0, 0, 0, 10));
	{
		UHorizontalBox* H = Bd.HBox();
		FBuilder::AddH(H, Bd.Image(Tex(TEXT("T_bag-icon")), 38, 38), FMargin(0, 0, 10, 0));
		UVerticalBox* V = Bd.VBox();
		FBuilder::Add(V, Bd.Text(TEXT("跑腿打工"), 15, Ink, true), FMargin(0));
		FBuilder::Add(V, Bd.Text(FString::Printf(TEXT("报酬 %s–%s，偶尔还送曲奇。"), *Money(State.ErrandPayMin), *Money(State.ErrandPayMax)), 13, Muted), FMargin(0));
		FBuilder::Add(V, Bd.Text(FString::Printf(TEXT("今日剩余 %d / %d 趟"), State.ErrandsLeft, State.ErrandCap), 13, Red, true), FMargin(0));
		FBuilder::AddH(H, V, FMargin(0), true);
		FBuilder::AddH(H, Bd.Button(TEXT("跑一趟"), [this]()
		{
			const FLCResult R = Game()->Errand();
			Beep(R.bOk);
			Toast(R.Text);
			OpenShop(R.bOk ? R.Text : FString());
		}, Ink, White, State.ErrandsLeft > 0), FMargin(0));
		FBuilder::Add(ModalBody, Bd.Box(H, Card, 14, FMargin(12, 10)), FMargin(0, 0, 0, 12));
	}
	FBuilder::Add(ModalBody, Bd.Text(TEXT("顺手买点东西（同样返现、送道具）"), 15, Ink, true), FMargin(0, 0, 0, 8));
	const FLCProductView* Pick = State.Products.FindByPredicate([&](const FLCProductView& P) { return P.Id == ShopPick && State.Wallet >= P.Price && !bEnded; });
	if (!Pick) ShopPick.Reset();
	UHorizontalBox* Goods = Bd.HBox();
	for (const FLCProductView& P : State.Products)
	{
		const FString Id = P.Id;
		UVerticalBox* G = Bd.VBox();
		FBuilder::Add(G, Bd.Image(Tex(TEXT("T_") + P.Id), 40, 40), FMargin(0, 0, 0, 4));
		FBuilder::Add(G, Bd.Text(P.Name, 13, Ink, true, false), FMargin(0));
		FBuilder::Add(G, Bd.Text(Money(P.Price), 13, Red, true, false), FMargin(0));
		UBorder* Pad = Bd.Box(G, FLinearColor::Transparent, 0, FMargin(10, 8));
		const bool bSel = P.Id == ShopPick;
		FBuilder::AddH(Goods, Bd.ButtonWith(Pad, [this, Id, Latest]()
		{
			if (ShopPick != Id) { ShopPick = Id; ShopQty = 1; }
			OpenShop(Latest);
		}, bSel ? RedSoft : Card, State.Wallet >= P.Price && !bEnded, 12), FMargin(0, 0, 6, 0), true);
	}
	FBuilder::Add(ModalBody, Goods, FMargin(0, 0, 0, 8));
	if (Pick)
	{
		const FLCProductView P = *Pick;
		FBuilder::Add(ModalBody, BuyPanel(P, [this, Latest]() { ShopPick.Reset(); ShopQty = 1; OpenShop(Latest); },
			[this, P](const FLCResult& R, int32 N)
			{
				Beep(R.bOk);
				Toast(R.Text);
				if (R.bOk) { ShopPick.Reset(); ShopQty = 1; }
				OpenShop(R.bOk ? FString::Printf(TEXT("谢谢惠顾！%s ×%d，返现已经到账了。"), *P.Name, N) : R.Text);
			}), FMargin(0));
	}
	else
	{
		FBuilder::Add(ModalBody, Bd.Text(TEXT("点选一件商品，选好数量后确认购买。"), 12, Muted), FMargin(0));
	}
	UHorizontalBox* A = DialogActions();
	FBuilder::AddH(A, Bd.Button(TEXT("回头见"), [this]() { CloseModal(); }, Line, Ink), FMargin(0));
}

void ULCHud::OpenBoard()
{
	if (!Game()) return;
	State = Game()->GetView();
	const FBuilder Bd = B();
	OpenModal(TEXT("梧桐里社区公告栏"), TEXT("board"));
	FBuilder::Add(ModalBody, Bd.Text(TEXT("公告栏每天早上贴出 3 项新任务，完成后在这里或手机首页领取奖励。"), 14, Ink), FMargin(0, 0, 0, 10));
	FBuilder::Add(ModalBody, QuestRows(true), FMargin(0, 0, 0, 6));
	FBuilder::Add(ModalBody, Bd.Text(TEXT("失物招领：橘猫「年糕」常在长椅上晒太阳，请勿惊扰。"), 12, Muted), FMargin(0));
	UHorizontalBox* A = DialogActions();
	FBuilder::AddH(A, Bd.Button(TEXT("看完了"), [this]() { CloseModal(); }, Ink, White), FMargin(0));
}

void ULCHud::OpenRest()
{
	if (!Game()) return;
	State = Game()->GetView();
	const FBuilder Bd = B();
	OpenModal(TEXT("休息到明天"), TEXT("rest"));
	const FString Dividend = State.StakeIncome ? FString::Printf(TEXT("便利店分红 %s 会在醒来时到账。"), *Money(State.StakeIncome)) : FString();
	FBuilder::Add(ModalBody, Bd.Text(FString::Printf(TEXT("进入下一天会补满 %d 次免费抽奖，邻居也能再次帮忙，跑腿次数和公告栏任务都会刷新。%s今天约好的曲奇要在休息前送到。钱包、进度和背包都会保留。"), State.SpinCap, *Dividend), 14, Ink), FMargin(0));
	UHorizontalBox* A = DialogActions();
	FBuilder::AddH(A, Bd.Button(TEXT("再玩一会儿"), [this]() { CloseModal(); }, Line, Ink), FMargin(0, 0, 8, 0));
	FBuilder::AddH(A, Bd.Button(State.bCanNextDay ? TEXT("过一天") : TEXT("今天还没开始活动"), [this]()
	{
		const FLCResult R = Game()->NextDay();
		CloseModal();
		Toast(R.Text);
		Beep(R.bOk);
	}, Ink, White, State.bCanNextDay), FMargin(0));
}

void ULCHud::OpenLog()
{
	if (!Game()) return;
	State = Game()->GetView();
	const FBuilder Bd = B();
	OpenModal(TEXT("行动记录"), TEXT("log"));
	for (const FLCLogEntry& E : State.Log)
	{
		UHorizontalBox* H = Bd.HBox();
		const FDateTime T = FDateTime::FromUnixTimestamp(E.Time / 1000) + (FDateTime::Now() - FDateTime::UtcNow());
		FBuilder::AddH(H, Bd.Text(T.ToString(TEXT("%H:%M")), 12, Muted, false, false), FMargin(0, 0, 8, 0));
		FBuilder::AddH(H, Bd.Box(Bd.Text(ULastCutGame::CategoryName(E.Type), 11, Ink, true, false), Line, 5, FMargin(6, 1)), FMargin(0, 0, 8, 0));
		FBuilder::AddH(H, Bd.Text(E.Text, 13, Ink), FMargin(0), true);
		FBuilder::Add(ModalBody, H, FMargin(0, 0, 0, 6));
	}
}

void ULCHud::OpenGuide()
{
	const FBuilder Bd = B();
	OpenModal(TEXT("玩法指南"), TEXT("guide"));
	const TCHAR* Paras[] = {
		TEXT("在手机上，点「幸运抽奖」转盘或翻牌。开局三抽合计可推进到约 36%，之后单抽大约推进 5% 到 10%，越接近 100% 越慢。群聊与邀新都有可能落空，落空后隔天可再试。群聊每次最多增加 3 个百分点。"),
		TEXT("在现实里，按 Q 放下手机，用 WASD 走动，移动鼠标环顾，按住 Shift 奔跑。面朝近处的门按 E 互动；也可以按左下角「前往」列表里的数字键，自动走过去。敲门后可以直接开口、先聊天或送曲奇伴手礼。王阿姨是熟人，她帮忙后还会给其他邻居打招呼，当天再去更容易说上话。"),
		TEXT("购物返现：用初始的 200 元游戏余额买日用品，每单返现 2 至 3 元。进入背包使用赠品。每天首访后，即使对方已帮忙或拒绝，仍可带一份曲奇回访一次。送出前会显示成功率，约好用曲奇换助力的邻居一定会兑现。"),
		TEXT("增量成长：手机里的「成长」页可以用钱包购买永久升级：更多抽奖次数、更快恢复、更高回应率与返现、便利店入股分红等，开新一轮也会保留。出门右手边的邻里便利店可以跑腿赚钱，路边公告栏每天贴出 3 项任务。人物头顶的金色标记表示可以去找对方，红色表示有约定或奖励待领。时间会随你的行动从早晨走向傍晚，回家上床即可休息到第二天。"),
		TEXT("画面左上角的任务栏会实时显示红包进度和今日任务（T 键收起）。进度自动保存。回家拿起手机后，即可领取达标的虚拟红包。")};
	for (const TCHAR* P : Paras) FBuilder::Add(ModalBody, Bd.Text(P, 14, Ink), FMargin(0, 0, 0, 10));
	UHorizontalBox* A = DialogActions();
	FBuilder::AddH(A, Bd.Button(TEXT("重新观看新手教程"), [this]() { CloseModal(); StartTutorial(); }, Line, Ink), FMargin(0, 0, 8, 0));
	FBuilder::AddH(A, Bd.Button(TEXT("知道了"), [this]() { CloseModal(); }, Ink, White), FMargin(0));
}

void ULCHud::OpenSettings()
{
	if (!PC) return;
	const FBuilder Bd = B();
	OpenModal(TEXT("游戏设置"), TEXT("settings"));
	auto Segment = [&](const FString& Title, const TArray<TPair<FString, TFunction<void()>>>& Options, int32 Selected)
	{
		FBuilder::Add(ModalBody, Bd.Text(Title, 15, Ink, true), FMargin(0, 0, 0, 6));
		UHorizontalBox* H = Bd.HBox();
		for (int32 i = 0; i < Options.Num(); ++i)
		{
			const bool bSel = i == Selected;
			TFunction<void()> Fn = Options[i].Value;
			FBuilder::AddH(H, Bd.Button(Options[i].Key, [this, Fn]() { Fn(); OpenSettings(); }, bSel ? Ink : Line, bSel ? White : Ink, true, 13), FMargin(0, 0, 6, 0), true);
		}
		FBuilder::Add(ModalBody, H, FMargin(0, 0, 0, 12));
	};
	Segment(TEXT("游戏画面"), {{TEXT("窗口化"), [this]() { PC->SetFullscreen(false); }}, {TEXT("全屏"), [this]() { PC->SetFullscreen(true); }}}, PC->IsFullscreen() ? 1 : 0);
	Segment(TEXT("画质（Lumen 全局光照与反射在“电影”与“极高”下最完整）"),
		{{TEXT("流畅"), [this]() { PC->SetQuality(1); }}, {TEXT("均衡"), [this]() { PC->SetQuality(2); }}, {TEXT("极高"), [this]() { PC->SetQuality(3); }}, {TEXT("电影"), [this]() { PC->SetQuality(4); }}},
		FMath::Clamp(PC->GetQuality() - 1, 0, 3));
	Segment(TEXT("音效"), {{TEXT("关闭"), [this]() { PC->SetSoundOn(false); }}, {TEXT("开启"), [this]() { PC->SetSoundOn(true); PC->PlayTone(true); }}}, PC->IsSoundOn() ? 1 : 0);
	FBuilder::Add(ModalBody, Bd.Text(FString::Printf(TEXT("鼠标灵敏度  %.1f×"), PC->GetSensitivity()), 15, Ink, true), FMargin(0, 0, 0, 6));
	UHorizontalBox* Sens = Bd.HBox();
	FBuilder::AddH(Sens, Bd.Button(TEXT("− 慢一点"), [this]() { PC->SetSensitivity(PC->GetSensitivity() - 0.1f); OpenSettings(); }, Line, Ink, true, 13), FMargin(0, 0, 6, 0), true);
	FBuilder::AddH(Sens, Bd.Button(TEXT("恢复默认"), [this]() { PC->SetSensitivity(1.f); OpenSettings(); }, Line, Ink, true, 13), FMargin(0, 0, 6, 0), true);
	FBuilder::AddH(Sens, Bd.Button(TEXT("+ 快一点"), [this]() { PC->SetSensitivity(PC->GetSensitivity() + 0.1f); OpenSettings(); }, Line, Ink, true, 13), FMargin(0), true);
	FBuilder::Add(ModalBody, Sens, FMargin(0, 0, 0, 12));
	UHorizontalBox* A = DialogActions();
	FBuilder::AddH(A, Bd.Button(TEXT("玩法指南"), [this]() { CloseModal(); OpenGuide(); }, Line, Ink), FMargin(0, 0, 8, 0));
	FBuilder::AddH(A, Bd.Button(TEXT("新手教程"), [this]() { CloseModal(); StartTutorial(); }, Line, Ink), FMargin(0, 0, 8, 0));
	FBuilder::AddH(A, Bd.Button(TEXT("退出游戏"), [this]() { PC->QuitToDesktop(); }, Line, Red), FMargin(0, 0, 8, 0));
	FBuilder::AddH(A, Bd.Button(TEXT("完成"), [this]() { CloseModal(); }, Ink, White), FMargin(0));
}

// ---------------------------------------------------------------- tutorial

void ULCHud::StartTutorial()
{
	if (PC && !PC->IsPhone() && PC->IsHome()) PC->SetPhone(true);
	NavigatePhone(TEXT("home"));
	ShowTutorialStep(0);
}

void ULCHud::ShowTutorialStep(int32 Index)
{
	struct FStep { const TCHAR* Title; const TCHAR* Text; };
	static const FStep Steps[] = {
		{TEXT("欢迎来到梧桐里"), TEXT("这是一款砍价生活模拟游戏。你的目标：把手机里「百元现金红包」的提现进度推到 100%，然后领取虚拟红包。接下来用一分钟认识一下怎么玩。")},
		{TEXT("主线：提现进度"), TEXT("进度在手机首页的进度卡片里。越接近 100% 涨得越慢，最后几步常常停在小数点后。达标后回到手机点「领取」。")},
		{TEXT("助力任务"), TEXT("幸运抽奖有免费次数，会随时间恢复；转发和邀新可能落空，隔天再试；购物返现能拿到道具。")},
		{TEXT("手机底栏"), TEXT("「商城」买东西返现，「背包」使用道具，「成长」用钱包买永久升级，开新一轮也会保留。")},
		{TEXT("放下手机，走出家门"), TEXT("按 Q 放下手机进入现实世界，再按一次（或走回茶几）拿起手机。街坊邻居的助力往往比手机更管用。")},
		{TEXT("走动与奔跑"), TEXT("WASD 走动，按住 Shift 奔跑，移动鼠标环顾四周，面对门或人按 E 互动。也可以按左下角「前往」列表里的数字键，自动走过去。")},
		{TEXT("任务栏"), TEXT("左上角实时显示主线进度和公告栏的今日任务。完成后去街边公告栏或手机首页领奖。按 T 可以收起。")},
		{TEXT("邻居与小店"), TEXT("人物头顶的金色标记表示可以去拜访，红色表示有约定或奖励待领。出门右手边是邻里便利店，可以跑腿赚钱、顺手买东西。")},
		{TEXT("过一天"), TEXT("次数用完了就回家上床休息。新的一天会补满抽奖次数，邻居、跑腿和任务都会刷新。")},
		{TEXT("设置"), TEXT("按 Esc 打开设置：画质、全屏或窗口化、鼠标灵敏度、音效，也可以随时重新观看本教程。")},
		{TEXT("开始吧！"), TEXT("行动记录会在画面上方出现一下再自动消失，按 L 查看全部。祝你早日砍到最后一刀！")}};
	const int32 Num = UE_ARRAY_COUNT(Steps);
	TutorialIndex = FMath::Clamp(Index, 0, Num - 1);
	const FBuilder Bd = B();
	OpenModal(Steps[TutorialIndex].Title, TEXT("tutorial"));
	bTutorial = true;
	FBuilder::Add(ModalBody, Bd.Text(FString::Printf(TEXT("%d / %d"), TutorialIndex + 1, Num), 12, Muted, true), FMargin(0, 0, 0, 6));
	FBuilder::Add(ModalBody, Bd.Text(Steps[TutorialIndex].Text, 16, Ink), FMargin(0, 0, 0, 6));
	UHorizontalBox* A = DialogActions();
	const bool bLast = TutorialIndex == Num - 1;
	if (TutorialIndex > 0) FBuilder::AddH(A, Bd.Button(TEXT("上一步"), [this]() { ShowTutorialStep(TutorialIndex - 1); }, Line, Ink), FMargin(0, 0, 8, 0));
	if (!bLast) FBuilder::AddH(A, Bd.Button(TEXT("跳过"), [this]() { CloseModal(); }, Line, Ink), FMargin(0, 0, 8, 0));
	FBuilder::AddH(A, Bd.Button(bLast ? TEXT("开始游戏") : TEXT("下一步"), [this, bLast]()
	{
		if (bLast) CloseModal();
		else ShowTutorialStep(TutorialIndex + 1);
	}, Red, White), FMargin(0));
}
