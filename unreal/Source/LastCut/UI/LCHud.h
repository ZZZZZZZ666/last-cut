#pragma once

#include "CoreMinimal.h"
#include "Blueprint/UserWidget.h"
#include "Game/LCTypes.h"
#include "UI/LCWidgets.h"
#include "LCHud.generated.h"

class ALCPlayerController;
class UCanvasPanel;
class UVerticalBox;
class UHorizontalBox;
class UTextBlock;
class UBorder;
class UScrollBox;
class UWidget;
class UEditableTextBox;
class ULastCutGame;

// The whole game UI, rebuilt in UMG from dist/ui.js and dist/game.css: the HUD, the phone with its pages
// (home, draws, sharing, inviting, the shop, the bag, upgrades), neighbour visits, the corner shop, the notice
// board, resting, the guide, settings, the action log and the first-run tutorial.
UCLASS()
class LASTCUT_API ULCHud : public UUserWidget
{
	GENERATED_BODY()
public:
	void Init(ALCPlayerController* InPC);
	void Refresh(const FLCView& View);
	void SetWorldState(bool bHome, bool bPhone, const FString& Nearby, bool bRunning);
	void Toast(const FString& Text, const FString& Tag = FString());
	void ShowPhone(bool bShow);

	void OpenNeighbor(const FString& Door, const FString& LatestReply = FString());
	void OpenShop(const FString& Latest = FString());
	void OpenBoard();
	void OpenRest();
	void OpenGuide();
	void OpenSettings();
	void OpenLog();
	void StartTutorial();
	bool IsModalOpen() const { return bModal || bTutorial; }
	void CloseModal();
	void NavigatePhone(const FString& Page);
	void ToggleQuestbar();
	// Number keys pick a destination from the travel list.
	FString DestinationForKey(int32 Index) const;

protected:
	virtual TSharedRef<SWidget> RebuildWidget() override;
	virtual void NativeTick(const FGeometry& MyGeometry, float InDeltaTime) override;

private:
	UPROPERTY() TObjectPtr<ALCPlayerController> PC;
	UPROPERTY() TObjectPtr<UCanvasPanel> RootCanvas;
	UPROPERTY() TObjectPtr<UTextBlock> PlaceText;
	UPROPERTY() TObjectPtr<UTextBlock> ModeText;
	UPROPERTY() TObjectPtr<UVerticalBox> QuestbarBody;
	UPROPERTY() TObjectPtr<UTextBlock> QuestbarCount;
	UPROPERTY() TObjectPtr<UTextBlock> WalletText;
	UPROPERTY() TObjectPtr<UTextBlock> DayText;
	UPROPERTY() TObjectPtr<UTextBlock> CashbackText;
	UPROPERTY() TObjectPtr<UTextBlock> SavedText;
	UPROPERTY() TObjectPtr<UVerticalBox> Notices;
	UPROPERTY() TObjectPtr<UBorder> InteractBox;
	UPROPERTY() TObjectPtr<UTextBlock> InteractText;
	UPROPERTY() TObjectPtr<UWidget> Crosshair;
	UPROPERTY() TObjectPtr<UVerticalBox> Destinations;
	UPROPERTY() TObjectPtr<UWidget> HintBar;
	UPROPERTY() TObjectPtr<UWidget> PhoneRoot;
	UPROPERTY() TObjectPtr<UTextBlock> PhoneTitle;
	UPROPERTY() TObjectPtr<UTextBlock> PhoneTime;
	UPROPERTY() TObjectPtr<UWidget> PhoneBack;
	UPROPERTY() TObjectPtr<UScrollBox> PhoneView;
	UPROPERTY() TObjectPtr<UHorizontalBox> Dock;
	UPROPERTY() TObjectPtr<UTextBlock> Countdown;
	UPROPERTY() TObjectPtr<UWidget> ModalRoot;
	UPROPERTY() TObjectPtr<UTextBlock> ModalTitle;
	UPROPERTY() TObjectPtr<UVerticalBox> ModalBody;
	UPROPERTY() TObjectPtr<UEditableTextBox> QtyInput;
	UPROPERTY() TObjectPtr<UWidget> QuestbarRoot;

	FLCView State;
	bool bHaveState = false;
	bool bHome = true, bPhone = true, bRunning = false;
	FString Nearby;
	FString Page = TEXT("home");
	FString Kind = TEXT("wheel");
	FString LastDraw, Feedback;
	bool bMissed = false;
	bool bDrawBusy = false;
	int32 Revealed = -1;
	int32 WheelLit = -1;
	float DrawTimer = 0.f, DrawTick = 0.f;
	int32 DrawSlot = -1;
	FLCResult PendingDraw;
	bool bModal = false, bTutorial = false;
	int32 TutorialIndex = 0;
	FString ViewStamp, WorldStamp, SeenLog;
	bool bSeenLogInit = false;
	FString ShopPick;
	int32 ShopQty = 1;
	FString ModalKind;
	bool bQuestbarOpen = true;
	TArray<TPair<FString, FString>> Choices;

	struct FNotice { TWeakObjectPtr<UWidget> Widget; float Age = 0.f; };
	TArray<FNotice> NoticeItems;
	TMap<FString, double> RecentNotices;

	LCUI::FBuilder B() const { LCUI::FBuilder Out; Out.Tree = WidgetTree; return Out; }
	ULastCutGame* Game() const;

	void BuildLayout();
	void RefreshPhone();
	void RefreshQuestbar();
	void RefreshDestinations();
	void LogNotices();
	void DoAct(const FLCResult& R);
	void Celebrate(const FLCResult& R);
	void Beep(bool bSuccess);

	UWidget* PageHome();
	UWidget* PageDraw();
	UWidget* PageSocial(bool bShare);
	UWidget* PageShop();
	UWidget* PageBag();
	UWidget* PageGrow();
	UWidget* QuestRows(bool bFromBoard);
	UWidget* NeighborCard(const FString& Id, const FString& Speech, const FString& Relation);
	UWidget* BuyPanel(const FLCProductView& P, TFunction<void()> OnCancel, TFunction<void(const FLCResult&, int32)> OnBought);
	UWidget* Row(UWidget* Icon, const FString& Title, const FString& Sub, const FString& Small, UWidget* Action);
	UWidget* Outcome(const FString& Text, bool bMiss = false);
	void Spin(int32 CardIndex);
	void ShowPrize(const FLCResult& R);
	void Order(const FString& Id);

	void OpenModal(const FString& Title, const FString& Kind);
	UHorizontalBox* DialogActions();
	void ShowTutorialStep(int32 Index);
	void ApplyInputMode();
	int32 ShopMax(const FLCProductView& P) const;
};
