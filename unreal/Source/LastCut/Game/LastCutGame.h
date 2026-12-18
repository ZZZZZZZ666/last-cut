#pragma once

#include "CoreMinimal.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "Containers/Ticker.h"
#include "LCTypes.h"
#include "LastCutGame.generated.h"

DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FLCStateChanged, const FLCView&, View);

// The game rules: progress, draws, neighbours, shop, upgrades, quests and saving.
// A line-for-line port of dist/engine.js. Money is in cents, effort in thousandths.
UCLASS()
class LASTCUT_API ULastCutGame : public UGameInstanceSubsystem
{
	GENERATED_BODY()
public:
	virtual void Initialize(FSubsystemCollectionBase& Collection) override;
	virtual void Deinitialize() override;

	static ULastCutGame* Get(const UObject* WorldContext);

	UFUNCTION(BlueprintCallable, Category = "LastCut") FLCView GetView();

	UFUNCTION(BlueprintCallable, Category = "LastCut") FLCResult Draw(const FString& Kind);
	UFUNCTION(BlueprintCallable, Category = "LastCut") FLCResult Share(const FString& Id);
	UFUNCTION(BlueprintCallable, Category = "LastCut") FLCResult Invite(const FString& Id);
	UFUNCTION(BlueprintCallable, Category = "LastCut") FLCResult Visit(const FString& Id, const FString& Approach = TEXT("direct"));
	UFUNCTION(BlueprintCallable, Category = "LastCut") FLCResult Buy(const FString& Id, int32 Qty = 1);
	UFUNCTION(BlueprintCallable, Category = "LastCut") FLCResult Use(const FString& Item);
	UFUNCTION(BlueprintCallable, Category = "LastCut") FLCResult NextDay();
	UFUNCTION(BlueprintCallable, Category = "LastCut") FLCResult Claim();
	UFUNCTION(BlueprintCallable, Category = "LastCut") FLCResult NewRound();
	UFUNCTION(BlueprintCallable, Category = "LastCut") FLCResult Errand();
	UFUNCTION(BlueprintCallable, Category = "LastCut") FLCResult Upgrade(const FString& Id);
	UFUNCTION(BlueprintCallable, Category = "LastCut") FLCResult ClaimQuest(int32 Index);

	// Broadcast after every successful action and once a second (spin refills, countdowns).
	UPROPERTY(BlueprintAssignable, Category = "LastCut") FLCStateChanged OnChanged;

	// Player settings stored in the same save slot.
	ULastCutSaveGame* Settings() const { return SaveObject; }
	void SaveSettings();

	static FString Money(int64 Cents);
	static FString Pct(double Value);
	static FString ItemName(const FString& Item);
	static FString CategoryName(const FString& Type);
	static int64 NowMs();

private:
	FLCState State;
	UPROPERTY() TObjectPtr<ULastCutSaveGame> SaveObject;
	bool bStorageOK = true;
	FRandomStream Rng;
	FTSTicker::FDelegateHandle TickHandle;

	FLCState Fresh(int32 Round, int64 Now);
	TArray<FLCQuestSlot> MakeQuests();
	bool Valid(const FLCState& S) const;
	void Load();
	void Save();
	void Note(const FString& Type, const FString& Text, int64 Now);

	int32 Lvl(const FString& Id) const;
	int32 Lvl(const FString& Id, const FLCState& S) const;
	int32 SpinCap() const;
	int32 SpinCap(const FLCState& S) const;
	int64 RefillMs() const;
	int32 ErrandCap() const;
	int32 Phase() const;
	void Recharge(int64 Now);
	FLCView Snapshot(int64 Now);
	FLCNeighborView NeighborView(int32 Index, bool bOpen) const;

	double Random() { return Rng.FRand(); }
	int32 RandomInt(int32 N) { return FMath::Min(N - 1, (int32)FMath::FloorToInt(Rng.FRand() * N)); }

	FLCResult Act(TFunctionRef<FLCResult(int64)> Fn, bool bRequireOpen = true);
	static FLCResult Fail(const FString& Text);
	FLCResult Success(const FString& Type, const FString& Text, int64 Now);
	int64 MaxShareEffort(int64 Upper) const;
	FLCResult Advance(const FString& Type, FString Story, double Power, int64 Now);
	FLCResult NoGain(const FString& Type, const FString& WhoName, const FString& Reply, int64 Now, const FString& Outcome = TEXT("declined"));
	FLCResult Social(bool bShare, const FString& Id);
	bool Tick(float DeltaTime);
	void Broadcast(int64 Now);
};
