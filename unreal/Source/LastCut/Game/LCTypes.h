#pragma once

#include "CoreMinimal.h"
#include "GameFramework/SaveGame.h"
#include "LCTypes.generated.h"

// Persistent game state. Mirrors the "version 5" save of the web build (dist/engine.js), with money in cents
// and progress effort in fixed-point thousandths, so the rules port one-to-one.

USTRUCT(BlueprintType)
struct FLCQuestSlot
{
	GENERATED_BODY()
	UPROPERTY(BlueprintReadOnly, SaveGame) FString Id;
	UPROPERTY(BlueprintReadOnly, SaveGame) bool bClaimed = false;
};

USTRUCT(BlueprintType)
struct FLCLogEntry
{
	GENERATED_BODY()
	UPROPERTY(BlueprintReadOnly, SaveGame) FString Type;
	UPROPERTY(BlueprintReadOnly, SaveGame) FString Text;
	UPROPERTY(BlueprintReadOnly, SaveGame) int64 Time = 0;
};

USTRUCT(BlueprintType)
struct FLCState
{
	GENERATED_BODY()
	UPROPERTY(SaveGame) int32 Version = 5;
	UPROPERTY(SaveGame) TMap<FString, int32> Upgrades;
	UPROPERTY(SaveGame) int32 Errands = 0;
	UPROPERTY(SaveGame) TMap<FString, int32> Stats;
	UPROPERTY(SaveGame) TArray<FLCQuestSlot> Quests;
	UPROPERTY(SaveGame) int32 Round = 1;
	UPROPERTY(SaveGame) int32 Day = 1;
	UPROPERTY(SaveGame) int32 DayActions = 0;
	UPROPERTY(SaveGame) int64 Wallet = 20000;
	UPROPERTY(SaveGame) int64 CashbackTotal = 0;
	UPROPERTY(SaveGame) int32 Orders = 0;
	UPROPERTY(SaveGame) int64 Effort = 0;
	UPROPERTY(SaveGame) bool bPaid = false;
	UPROPERTY(SaveGame) int32 Spins = 3;
	UPROPERTY(SaveGame) int64 NextSpinAt = 0;
	UPROPERTY(SaveGame) int32 Draws = 0;
	UPROPERTY(SaveGame) int32 Actions = 0;
	UPROPERTY(SaveGame) TArray<FString> Groups;
	UPROPERTY(SaveGame) TArray<FString> Contacts;
	UPROPERTY(SaveGame) TArray<FString> Neighbors;
	UPROPERTY(SaveGame) TMap<FString, int32> Inventory;
	UPROPERTY(SaveGame) bool bBoostArmed = false;
	UPROPERTY(SaveGame) bool bGiftArmed = false;
	UPROPERTY(SaveGame) TArray<FString> FailedGroups;
	UPROPERTY(SaveGame) TArray<FString> FailedContacts;
	UPROPERTY(SaveGame) TMap<FString, int32> Familiarity;
	UPROPERTY(SaveGame) TMap<FString, FString> Outcomes;
	UPROPERTY(SaveGame) TMap<FString, FString> ReturnVisits;
	UPROPERTY(SaveGame) TArray<FLCLogEntry> Log;
};

UCLASS()
class LASTCUT_API ULastCutSaveGame : public USaveGame
{
	GENERATED_BODY()
public:
	UPROPERTY(SaveGame) FLCState State;
	// Player settings kept beside the game state (the web build kept them in localStorage).
	UPROPERTY(SaveGame) float Sensitivity = 1.f;
	UPROPERTY(SaveGame) bool bSound = false;
	UPROPERTY(SaveGame) bool bTutorialDone = false;
	UPROPERTY(SaveGame) bool bQuestbarOpen = true;
	UPROPERTY(SaveGame) int32 Quality = 3;
};

// Result of a player action. Matches the {ok, text, delta, ...} objects returned by the web engine.
USTRUCT(BlueprintType)
struct FLCResult
{
	GENERATED_BODY()
	UPROPERTY(BlueprintReadOnly) bool bOk = false;
	UPROPERTY(BlueprintReadOnly) FString Text;
	UPROPERTY(BlueprintReadOnly) double Delta = 0;
	UPROPERTY(BlueprintReadOnly) double Progress = 0;
	UPROPERTY(BlueprintReadOnly) FString Outcome;
	UPROPERTY(BlueprintReadOnly) FString Reply;
	UPROPERTY(BlueprintReadOnly) int32 Slot = -1;
	UPROPERTY(BlueprintReadOnly) FString Label;
	UPROPERTY(BlueprintReadOnly) int64 Amount = 0;
	UPROPERTY(BlueprintReadOnly) int64 Cashback = 0;
	UPROPERTY(BlueprintReadOnly) int32 Qty = 0;
};

USTRUCT(BlueprintType)
struct FLCTargetView
{
	GENERATED_BODY()
	UPROPERTY(BlueprintReadOnly) FString Id;
	UPROPERTY(BlueprintReadOnly) FString Name;
	UPROPERTY(BlueprintReadOnly) int32 Chance = 0;
	UPROPERTY(BlueprintReadOnly) bool bUsed = false;
	UPROPERTY(BlueprintReadOnly) bool bAttempted = false;
	UPROPERTY(BlueprintReadOnly) bool bAvailable = false;
};

USTRUCT(BlueprintType)
struct FLCNeighborView
{
	GENERATED_BODY()
	UPROPERTY(BlueprintReadOnly) FString Id;
	UPROPERTY(BlueprintReadOnly) FString Name;
	UPROPERTY(BlueprintReadOnly) bool bUsed = false;
	UPROPERTY(BlueprintReadOnly) bool bPendingGift = false;
	UPROPERTY(BlueprintReadOnly) bool bGiftReturnAvailable = false;
	UPROPERTY(BlueprintReadOnly) bool bGiftReturnUsed = false;
	UPROPERTY(BlueprintReadOnly) int32 GiftReturnChance = 0;
	UPROPERTY(BlueprintReadOnly) FString FirstOutcome;
	UPROPERTY(BlueprintReadOnly) bool bAvailable = false;
	UPROPERTY(BlueprintReadOnly) bool bReferred = false;
	UPROPERTY(BlueprintReadOnly) int32 ChanceDirect = 0;
	UPROPERTY(BlueprintReadOnly) int32 ChanceChat = 0;
	UPROPERTY(BlueprintReadOnly) int32 ChanceGift = 0;
	UPROPERTY(BlueprintReadOnly) FString FamiliarityLabel;
	UPROPERTY(BlueprintReadOnly) FString LastOutcome;

	int32 Chance(const FString& Approach) const
	{
		return Approach == TEXT("chat") ? ChanceChat : Approach == TEXT("gift") ? ChanceGift : ChanceDirect;
	}
};

USTRUCT(BlueprintType)
struct FLCProductView
{
	GENERATED_BODY()
	UPROPERTY(BlueprintReadOnly) FString Id;
	UPROPERTY(BlueprintReadOnly) FString Name;
	UPROPERTY(BlueprintReadOnly) int64 Price = 0;
	UPROPERTY(BlueprintReadOnly) FString Item;
};

USTRUCT(BlueprintType)
struct FLCUpgradeView
{
	GENERATED_BODY()
	UPROPERTY(BlueprintReadOnly) FString Id;
	UPROPERTY(BlueprintReadOnly) FString Name;
	UPROPERTY(BlueprintReadOnly) FString Desc;
	UPROPERTY(BlueprintReadOnly) int32 Max = 0;
	UPROPERTY(BlueprintReadOnly) int32 Level = 0;
	// -1 when the upgrade is at its maximum level.
	UPROPERTY(BlueprintReadOnly) int64 Cost = -1;
};

USTRUCT(BlueprintType)
struct FLCQuestView
{
	GENERATED_BODY()
	UPROPERTY(BlueprintReadOnly) int32 Index = 0;
	UPROPERTY(BlueprintReadOnly) FString Id;
	UPROPERTY(BlueprintReadOnly) FString Text;
	UPROPERTY(BlueprintReadOnly) int32 Goal = 0;
	UPROPERTY(BlueprintReadOnly) int32 Progress = 0;
	UPROPERTY(BlueprintReadOnly) bool bClaimed = false;
	UPROPERTY(BlueprintReadOnly) bool bDone = false;
	UPROPERTY(BlueprintReadOnly) FString Reward;
};

// Read-only snapshot for the UI, the same shape as snapshot() in the web engine.
USTRUCT(BlueprintType)
struct FLCView
{
	GENERATED_BODY()
	UPROPERTY(BlueprintReadOnly) int64 Wallet = 0;
	UPROPERTY(BlueprintReadOnly) int64 CashbackTotal = 0;
	UPROPERTY(BlueprintReadOnly) int64 Reward = 0;
	UPROPERTY(BlueprintReadOnly) int64 RewardTotal = 0;
	UPROPERTY(BlueprintReadOnly) double Progress = 0;
	UPROPERTY(BlueprintReadOnly) int32 Phase = 0;
	UPROPERTY(BlueprintReadOnly) FString PhaseName;
	UPROPERTY(BlueprintReadOnly) bool bReady = false;
	UPROPERTY(BlueprintReadOnly) bool bPaid = false;
	UPROPERTY(BlueprintReadOnly) int32 Round = 1;
	UPROPERTY(BlueprintReadOnly) int32 Day = 1;
	UPROPERTY(BlueprintReadOnly) int32 Spins = 0;
	UPROPERTY(BlueprintReadOnly) int32 SpinCap = 3;
	UPROPERTY(BlueprintReadOnly) int32 SpinWait = 0;
	UPROPERTY(BlueprintReadOnly) int32 RefillSec = 20;
	UPROPERTY(BlueprintReadOnly) bool bCanNextDay = false;
	UPROPERTY(BlueprintReadOnly) int32 DayActions = 0;
	UPROPERTY(BlueprintReadOnly) int32 Actions = 0;
	UPROPERTY(BlueprintReadOnly) int32 Orders = 0;
	UPROPERTY(BlueprintReadOnly) int32 Draws = 0;
	UPROPERTY(BlueprintReadOnly) TMap<FString, int32> Inventory;
	UPROPERTY(BlueprintReadOnly) bool bBoostArmed = false;
	UPROPERTY(BlueprintReadOnly) bool bGiftArmed = false;
	UPROPERTY(BlueprintReadOnly) TArray<FLCTargetView> Groups;
	UPROPERTY(BlueprintReadOnly) TArray<FLCTargetView> Contacts;
	UPROPERTY(BlueprintReadOnly) TArray<FLCNeighborView> Neighbors;
	UPROPERTY(BlueprintReadOnly) TArray<FLCProductView> Products;
	UPROPERTY(BlueprintReadOnly) TArray<FLCLogEntry> Log;
	UPROPERTY(BlueprintReadOnly) bool bStorageOK = true;
	UPROPERTY(BlueprintReadOnly) int64 CashbackMin = 0;
	UPROPERTY(BlueprintReadOnly) int64 CashbackMax = 0;
	UPROPERTY(BlueprintReadOnly) int32 ErrandsLeft = 0;
	UPROPERTY(BlueprintReadOnly) int32 ErrandCap = 0;
	UPROPERTY(BlueprintReadOnly) int64 ErrandPayMin = 0;
	UPROPERTY(BlueprintReadOnly) int64 ErrandPayMax = 0;
	UPROPERTY(BlueprintReadOnly) int64 StakeIncome = 0;
	UPROPERTY(BlueprintReadOnly) int32 PowerBonus = 0;
	UPROPERTY(BlueprintReadOnly) TArray<FLCUpgradeView> Upgrades;
	UPROPERTY(BlueprintReadOnly) TArray<FLCQuestView> Quests;

	int32 Inv(const FString& Id) const { const int32* N = Inventory.Find(Id); return N ? *N : 0; }
	const FLCNeighborView* Neighbor(const FString& Id) const { return Neighbors.FindByPredicate([&](const FLCNeighborView& N) { return N.Id == Id; }); }
};
