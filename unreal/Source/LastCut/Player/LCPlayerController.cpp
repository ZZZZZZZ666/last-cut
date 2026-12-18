#include "LCPlayerController.h"
#include "LCCharacter.h"
#include "World/LCWorld.h"
#include "UI/LCHud.h"
#include "Game/LastCutGame.h"
#include "EnhancedInputComponent.h"
#include "EnhancedInputSubsystems.h"
#include "InputMappingContext.h"
#include "InputAction.h"
#include "InputModifiers.h"
#include "Camera/CameraComponent.h"
#include "Camera/PlayerCameraManager.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/GameUserSettings.h"
#include "Kismet/GameplayStatics.h"
#include "Kismet/KismetSystemLibrary.h"
#include "Sound/SoundWaveProcedural.h"
#include "Engine/LocalPlayer.h"
#include "Engine/World.h"

using namespace LC;

ALCPlayerController::ALCPlayerController()
{
	bShowMouseCursor = false;
}

ALCCharacter* ALCPlayerController::Body() const { return Cast<ALCCharacter>(GetPawn()); }
ALCWorld* ALCPlayerController::World() const { return ALCWorld::Find(this); }

FVector2D ALCPlayerController::PlayerXZ() const
{
	const APawn* P = GetPawn();
	return P ? FromUE(Place, P->GetActorLocation()) : FVector2D::ZeroVector;
}

// ---------------------------------------------------------------- setup

namespace
{
	UInputAction* MakeAction(UObject* Outer, const TCHAR* Name, EInputActionValueType Type)
	{
		UInputAction* A = NewObject<UInputAction>(Outer, Name);
		A->ValueType = Type;
		return A;
	}
	void Map(UInputMappingContext* C, UInputAction* A, const FKey& Key, bool bNegate = false, bool bSwizzle = false)
	{
		FEnhancedActionKeyMapping& M = C->MapKey(A, Key);
		if (bSwizzle)
		{
			UInputModifierSwizzleAxis* S = NewObject<UInputModifierSwizzleAxis>(C);
			S->Order = EInputAxisSwizzle::YXZ;
			M.Modifiers.Add(S);
		}
		if (bNegate) M.Modifiers.Add(NewObject<UInputModifierNegate>(C));
	}
}

void ALCPlayerController::SetupInputComponent()
{
	Super::SetupInputComponent();
	Context = NewObject<UInputMappingContext>(this, TEXT("IMC_LastCut"));
	MoveAction = MakeAction(this, TEXT("IA_Move"), EInputActionValueType::Axis2D);
	LookAction = MakeAction(this, TEXT("IA_Look"), EInputActionValueType::Axis2D);
	RunAction = MakeAction(this, TEXT("IA_Run"), EInputActionValueType::Boolean);
	InteractAction = MakeAction(this, TEXT("IA_Interact"), EInputActionValueType::Boolean);
	PhoneAction = MakeAction(this, TEXT("IA_Phone"), EInputActionValueType::Boolean);
	MenuAction = MakeAction(this, TEXT("IA_Menu"), EInputActionValueType::Boolean);
	GuideAction = MakeAction(this, TEXT("IA_Guide"), EInputActionValueType::Boolean);
	LogAction = MakeAction(this, TEXT("IA_Log"), EInputActionValueType::Boolean);
	QuestAction = MakeAction(this, TEXT("IA_Quest"), EInputActionValueType::Boolean);

	// WASD and arrows: X = right, Y = forward.
	Map(Context, MoveAction, EKeys::W, false, true);
	Map(Context, MoveAction, EKeys::Up, false, true);
	Map(Context, MoveAction, EKeys::S, true, true);
	Map(Context, MoveAction, EKeys::Down, true, true);
	Map(Context, MoveAction, EKeys::D);
	Map(Context, MoveAction, EKeys::Right);
	Map(Context, MoveAction, EKeys::A, true);
	Map(Context, MoveAction, EKeys::Left, true);
	Map(Context, MoveAction, EKeys::Gamepad_Left2D);
	Map(Context, LookAction, EKeys::Mouse2D);
	Map(Context, RunAction, EKeys::LeftShift);
	Map(Context, RunAction, EKeys::RightShift);
	Map(Context, InteractAction, EKeys::E);
	Map(Context, InteractAction, EKeys::Gamepad_FaceButton_Bottom);
	Map(Context, PhoneAction, EKeys::Q);
	Map(Context, PhoneAction, EKeys::Gamepad_FaceButton_Top);
	Map(Context, MenuAction, EKeys::Escape);
	Map(Context, MenuAction, EKeys::Gamepad_Special_Right);
	Map(Context, GuideAction, EKeys::F1);
	Map(Context, LogAction, EKeys::L);
	Map(Context, QuestAction, EKeys::T);
	const FKey Numbers[] = {EKeys::One, EKeys::Two, EKeys::Three, EKeys::Four, EKeys::Five, EKeys::Six};
	for (int32 i = 0; i < 6; ++i)
	{
		UInputAction* A = MakeAction(this, *FString::Printf(TEXT("IA_Travel%d"), i + 1), EInputActionValueType::Boolean);
		Map(Context, A, Numbers[i]);
		TravelActions.Add(A);
	}

	if (UEnhancedInputComponent* EI = Cast<UEnhancedInputComponent>(InputComponent))
	{
		EI->BindAction(MoveAction, ETriggerEvent::Triggered, this, &ALCPlayerController::OnMove);
		EI->BindAction(LookAction, ETriggerEvent::Triggered, this, &ALCPlayerController::OnLook);
		EI->BindAction(RunAction, ETriggerEvent::Started, this, &ALCPlayerController::OnRunStart);
		EI->BindAction(RunAction, ETriggerEvent::Completed, this, &ALCPlayerController::OnRunStop);
		EI->BindAction(InteractAction, ETriggerEvent::Started, this, &ALCPlayerController::OnInteract);
		EI->BindAction(PhoneAction, ETriggerEvent::Started, this, &ALCPlayerController::OnPhone);
		EI->BindAction(MenuAction, ETriggerEvent::Started, this, &ALCPlayerController::OnMenu);
		EI->BindAction(GuideAction, ETriggerEvent::Started, this, &ALCPlayerController::OnGuide);
		EI->BindAction(LogAction, ETriggerEvent::Started, this, &ALCPlayerController::OnLog);
		EI->BindAction(QuestAction, ETriggerEvent::Started, this, &ALCPlayerController::OnQuest);
		for (int32 i = 0; i < TravelActions.Num(); ++i)
		{
			EI->BindActionValueLambda(TravelActions[i], ETriggerEvent::Started, [this, i](const FInputActionValue&) { OnTravel(i); });
		}
	}
}

void ALCPlayerController::BeginPlay()
{
	Super::BeginPlay();
	if (!IsLocalController()) return;
	if (UEnhancedInputLocalPlayerSubsystem* Sub = ULocalPlayer::GetSubsystem<UEnhancedInputLocalPlayerSubsystem>(GetLocalPlayer()))
	{
		Sub->AddMappingContext(Context, 0);
	}
	if (PlayerCameraManager)
	{
		PlayerCameraManager->ViewPitchMin = -75.f;
		PlayerCameraManager->ViewPitchMax = 70.f;
	}
	ULastCutGame* Game = ULastCutGame::Get(this);
	if (Game && Game->Settings())
	{
		Sensitivity = Game->Settings()->Sensitivity;
		Quality = Game->Settings()->Quality;
	}
	SetQuality(Quality);

	Hud = CreateWidget<ULCHud>(this, ULCHud::StaticClass());
	Hud->Init(this);
	Hud->AddToViewport();

	Teleport(EPlace::Home, -0.5, 0.16, -0.06, 0.056);
	bPhone = true;
	if (Game)
	{
		Game->OnChanged.AddDynamic(this, &ALCPlayerController::HandleGameChanged);
		const FLCView View = Game->GetView();
		OnGameChanged(View);
		if (ALCWorld* W = World()) W->SetTime(FMath::Min(1.f, View.DayActions / 14.f), true);
	}
	UpdateWorldState();
	Hud->ShowPhone(true);
	RefreshInputMode();
	const bool bShotRun = FCString::Strifind(FCommandLine::Get(), TEXT("LastCutShot=")) != nullptr;
	if (Game && Game->Settings() && !Game->Settings()->bTutorialDone && (!bShotRun || FParse::Param(FCommandLine::Get(), TEXT("LastCutTutorial"))))
	{
		FTimerHandle T;
		GetWorldTimerManager().SetTimer(T, [this]() { if (Hud) Hud->StartTutorial(); }, 0.8f, false);
	}
	// -LastCutShot=<file>: render a few frames, save a screenshot and quit (used to check the look headlessly).
	FString Shot;
	if (FParse::Value(FCommandLine::Get(), TEXT("LastCutShot="), Shot))
	{
		FString Pose;
		FParse::Value(FCommandLine::Get(), TEXT("LastCutPose="), Pose, false);
		TArray<FString> P;
		Pose.ParseIntoArray(P, TEXT(","));
		if (P.Num() >= 4)
		{
			bPhone = P.Num() >= 6 && P[5] == TEXT("phone");
			Teleport(P[0] == TEXT("street") ? EPlace::Street : EPlace::Home, FCString::Atod(*P[1]), FCString::Atod(*P[2]), FCString::Atod(*P[3]), P.Num() >= 5 ? FCString::Atod(*P[4]) : 0.04);
			Hud->ShowPhone(bPhone);
			if (World()) World()->SetPhoneVisible(!bPhone);
		}
		float TimeOfDay = -1;
		if (FParse::Value(FCommandLine::Get(), TEXT("LastCutTime="), TimeOfDay) && World()) { TimeOverride = TimeOfDay; World()->SetTime(TimeOfDay, true); }
		// -LastCutGo=<goal>: walk there on its own and interact (checks routing, prompts and dialogs).
		// -LastCutPage=<phone page>: open that phone page.
		FString Go, PageArg;
		if (FParse::Value(FCommandLine::Get(), TEXT("LastCutGo="), Go))
		{
			FTimerHandle G;
			GetWorldTimerManager().SetTimer(G, [this, Go]() { MoveTo(Go); }, 2.f, false);
		}
		if (FParse::Value(FCommandLine::Get(), TEXT("LastCutPage="), PageArg) && Hud) Hud->NavigatePhone(PageArg);
		float Delay = 9.f;
		FParse::Value(FCommandLine::Get(), TEXT("LastCutDelay="), Delay);
		FTimerHandle T;
		GetWorldTimerManager().SetTimer(T, [this, Shot]()
		{
			FScreenshotRequest::RequestScreenshot(Shot, true, false);
			FTimerHandle Q;
			GetWorldTimerManager().SetTimer(Q, [this]() { UKismetSystemLibrary::QuitGame(this, this, EQuitPreference::Quit, false); }, 2.f, false);
		}, Delay, false);
	}
}

// ---------------------------------------------------------------- state

void ALCPlayerController::Teleport(EPlace P, double X, double Z, double Yaw, double Pitch)
{
	Place = P;
	if (APawn* Me = GetPawn())
	{
		Me->SetActorLocation(ToUE(P, X, 0, Z) + FVector(0, 0, 90), false, nullptr, ETeleportType::TeleportPhysics);
		if (ACharacter* C = Cast<ACharacter>(Me)) C->GetCharacterMovement()->StopMovementImmediately();
	}
	SetControlRotation(FRotator(-FMath::RadiansToDegrees(Pitch), YawToUE(P, Yaw), 0));
	LastPos = FVector2D(X, Z);
}

void ALCPlayerController::StopAuto()
{
	Travel.Reset();
	AutoGoal.Reset();
	NextGoal.Reset();
	StuckTimer = 0.f;
}

bool ALCPlayerController::Blocked() const
{
	return (Hud && Hud->IsModalOpen()) || bFading;
}

bool ALCPlayerController::SetPhone(bool bValue)
{
	if (bValue && Place != EPlace::Home) return false;
	StopAuto();
	bPhone = bValue;
	if (bPhone)
	{
		// Glance down at the coffee table as the phone comes up.
		FRotator R = GetControlRotation();
		R.Pitch = FMath::Clamp(FRotator::NormalizeAxis(R.Pitch), -25.f, 10.f);
		SetControlRotation(R);
	}
	if (ALCWorld* W = World()) W->SetPhoneVisible(!bPhone);
	if (Hud) Hud->ShowPhone(bPhone);
	RefreshInputMode();
	UpdateWorldState();
	return true;
}

void ALCPlayerController::TogglePhone()
{
	if (bPhone) { SetPhone(false); return; }
	if (Nearby == TEXT("phone")) { SetPhone(true); return; }
	MoveTo(TEXT("phone"));
	if (Hud) Hud->Toast(Place == EPlace::Street ? TEXT("正在回家拿手机。") : TEXT("正在走向茶几。"));
}

void ALCPlayerController::RefreshInputMode()
{
	const bool bUI = bPhone || (Hud && Hud->IsModalOpen());
	if (bUI)
	{
		FInputModeGameAndUI Mode;
		Mode.SetLockMouseToViewportBehavior(EMouseLockMode::DoNotLock);
		Mode.SetHideCursorDuringCapture(false);
		SetInputMode(Mode);
		bShowMouseCursor = true;
	}
	else
	{
		SetInputMode(FInputModeGameOnly());
		bShowMouseCursor = false;
	}
}

void ALCPlayerController::Enter(const FString& Id)
{
	// Fade through black, then appear on the other side of the door.
	bFading = true;
	PendingEnter = Id;
	FadeTimer = 0.28f;
	if (PlayerCameraManager) PlayerCameraManager->StartCameraFade(0.f, 1.f, 0.25f, FLinearColor::Black, false, true);
}

bool ALCPlayerController::Perform(const FString& Id)
{
	if (bPhone || (Hud && Hud->IsModalOpen())) return false;
	if (Id == TEXT("home") || Id == TEXT("exit")) { Enter(Id); return true; }
	const FString Next = NextGoal;
	StopAuto();
	if (!Hud) return false;
	if (Id == TEXT("phone")) SetPhone(true);
	else if (Id.StartsWith(TEXT("neighbor"))) Hud->OpenNeighbor(Id);
	else if (Id == TEXT("shop")) Hud->OpenShop();
	else if (Id == TEXT("board")) Hud->OpenBoard();
	else if (Id == TEXT("bed")) Hud->OpenRest();
	RefreshInputMode();
	return true;
}

bool ALCPlayerController::MoveTo(const FString& Id)
{
	if (bPhone || Blocked()) return false;
	StopAuto();
	FString Target = Id;
	if (!FindGoal(Place, Id))
	{
		if (Place == EPlace::Street && FindGoal(EPlace::Home, Id)) Target = TEXT("home");
		else if (Place == EPlace::Home && FindGoal(EPlace::Street, Id) && Id != TEXT("home")) Target = TEXT("exit");
		else return false;
		NextGoal = Id;
	}
	const FGoal* G = FindGoal(Place, Target);
	const FVector2D P = PlayerXZ();
	Travel = Route(Place, P.X, P.Y, G->X, G->Z);
	if (!Travel.Num() && FVector2D::Distance(P, FVector2D(G->X, G->Z)) > 0.3) { NextGoal.Reset(); return false; }
	AutoGoal = Target;
	return true;
}

FString ALCPlayerController::ComputeNearby() const
{
	const ALCWorld* W = World();
	if (!W || !PlayerCameraManager) return FString();
	const FVector Start = PlayerCameraManager->GetCameraLocation();
	const FVector Dir = PlayerCameraManager->GetCameraRotation().Vector();
	const FString Id = W->PickGoal(Place, Start, Dir);
	const FGoal* G = Id.IsEmpty() ? nullptr : FindGoal(Place, Id);
	return G && FVector2D::Distance(PlayerXZ(), FVector2D(G->X, G->Z)) < 1.45 ? Id : FString();
}

void ALCPlayerController::UpdateWorldState()
{
	if (!Hud) return;
	const ALCCharacter* C = Body();
	Hud->SetWorldState(Place == EPlace::Home, bPhone, Nearby, C && C->IsRunning() && C->IsWalking());
}

void ALCPlayerController::HandleGameChanged(const FLCView& View) { OnGameChanged(View); }

void ALCPlayerController::OnGameChanged(const FLCView& S)
{
	if (Hud) Hud->Refresh(S);
	ALCWorld* W = World();
	if (!W) return;
	// Markers: gold = worth visiting, red = a promise or reward waiting (markers() in ui.js).
	const TCHAR* Doors[][2] = {{TEXT("neighbor1"), TEXT("aunt")}, {TEXT("neighbor2"), TEXT("chen")}, {TEXT("neighbor3"), TEXT("zhou")}};
	for (const auto& D : Doors)
	{
		const FLCNeighborView* N = S.Neighbor(D[1]);
		int32 Kind = 0;
		if (N && !S.bReady && !S.bPaid) Kind = N->bPendingGift ? 2 : N->bAvailable ? 1 : 0;
		W->SetMarker(D[0], Kind);
	}
	W->SetMarker(TEXT("shop"), S.ErrandsLeft > 0 ? 1 : 0);
	bool bReward = false;
	for (const FLCQuestView& Q : S.Quests) bReward |= Q.bDone && !Q.bClaimed;
	W->SetMarker(TEXT("board"), bReward ? 2 : 0);
	if (TimeOverride < 0.f) W->SetTime(FMath::Min(1.f, S.DayActions / 14.f));
}

// ---------------------------------------------------------------- tick

void ALCPlayerController::PlayerTick(float DeltaTime)
{
	Super::PlayerTick(DeltaTime);
	if (bFading)
	{
		FadeTimer -= DeltaTime;
		if (FadeTimer <= 0.f)
		{
			bFading = false;
			const FString Next = NextGoal;
			StopAuto();
			if (PendingEnter == TEXT("exit")) Teleport(EPlace::Street, -8.34, 3.05, 1.75);
			else Teleport(EPlace::Home, 3.37, 5.4, -2.39);
			if (PlayerCameraManager) PlayerCameraManager->StartCameraFade(1.f, 0.f, 0.35f, FLinearColor::Black, false, false);
			if (!Next.IsEmpty()) MoveTo(Next);
		}
		return;
	}
	ALCCharacter* C = Body();
	if (!C) return;
	C->SetRunning(bRunHeld && !bPhone);
	if (Blocked() || bPhone)
	{
		Nearby = bPhone ? FString() : Nearby;
		UpdateWorldState();
		return;
	}

	const FVector2D P = PlayerXZ();
	if (Travel.Num())
	{
		// Follow the route; face a point a few steps ahead.
		C->GetCharacterMovement()->MaxWalkSpeed = bRunHeld ? 560.f : 340.f;
		const FVector2D Aim = Travel[FMath::Min(Travel.Num() - 1, 4)];
		const double WantYaw = YawToUE(Place, FMath::Atan2(Aim.X - P.X, Aim.Y - P.Y));
		FRotator R = GetControlRotation();
		R.Yaw = FMath::FixedTurn(R.Yaw, WantYaw, DeltaTime * 270.f);
		R.Pitch = FMath::FixedTurn(FRotator::NormalizeAxis(R.Pitch), -4.3f, DeltaTime * 100.f);
		SetControlRotation(R);
		const FVector2D Next = Travel[0];
		if (FVector2D::Distance(P, Next) < 0.14)
		{
			Travel.RemoveAt(0);
			StuckTimer = 0.f;
		}
		else
		{
			const FVector Target = ToUE(Place, Next.X, 0, Next.Y);
			FVector Dir = Target - C->GetActorLocation();
			Dir.Z = 0;
			C->AddMovementInput(Dir.GetSafeNormal());
			StuckTimer = FVector2D::Distance(P, LastPos) < 0.004 ? StuckTimer + DeltaTime : 0.f;
			if (StuckTimer > 0.6f)
			{
				// Nudged against something: skip ahead to the waypoint.
				C->SetActorLocation(Target + FVector(0, 0, 90), false, nullptr, ETeleportType::TeleportPhysics);
				Travel.RemoveAt(0);
				StuckTimer = 0.f;
			}
		}
	}
	else if (!AutoGoal.IsEmpty())
	{
		const FGoal* G = FindGoal(Place, AutoGoal);
		if (!G) { StopAuto(); }
		else
		{
			const double Dist = FVector2D::Distance(P, FVector2D(G->LookX, G->LookZ));
			const double WantPitch = -FMath::RadiansToDegrees(FMath::Atan2(1.5 - G->Aim, FMath::Max(Dist, 0.1)));
			const double WantYaw = YawToUE(Place, FMath::Atan2(G->LookX - P.X, G->LookZ - P.Y));
			FRotator R = GetControlRotation();
			R.Yaw = FMath::FixedTurn(R.Yaw, WantYaw, DeltaTime * 270.f);
			R.Pitch = FMath::FixedTurn(FRotator::NormalizeAxis(R.Pitch), WantPitch, DeltaTime * 220.f);
			SetControlRotation(R);
			if (FMath::Abs(FRotator::NormalizeAxis(R.Yaw - WantYaw)) < 3.0 && FMath::Abs(FRotator::NormalizeAxis(R.Pitch - WantPitch)) < 3.0)
			{
				const FString Action = AutoGoal;
				AutoGoal.Reset();
				Perform(Action);
			}
		}
	}
	else
	{
		C->SetRunning(bRunHeld);
	}
	LastPos = P;
	Nearby = ComputeNearby();
	UpdateWorldState();
}

// ---------------------------------------------------------------- input

void ALCPlayerController::OnMove(const FInputActionValue& V)
{
	if (Blocked() || bPhone) return;
	const FVector2D In = V.Get<FVector2D>();
	if (In.IsNearlyZero()) return;
	if (Travel.Num() || !AutoGoal.IsEmpty()) StopAuto();
	if (APawn* P = GetPawn())
	{
		const FRotator Yaw(0, GetControlRotation().Yaw, 0);
		P->AddMovementInput(FRotationMatrix(Yaw).GetUnitAxis(EAxis::X), In.Y);
		P->AddMovementInput(FRotationMatrix(Yaw).GetUnitAxis(EAxis::Y), In.X);
	}
}

void ALCPlayerController::OnLook(const FInputActionValue& V)
{
	if (Blocked() || bPhone) return;
	const FVector2D In = V.Get<FVector2D>();
	AddYawInput(In.X * 0.11f * Sensitivity);
	AddPitchInput(-In.Y * 0.11f * Sensitivity);
}

void ALCPlayerController::OnRunStart(const FInputActionValue&) { bRunHeld = true; }
void ALCPlayerController::OnRunStop(const FInputActionValue&) { bRunHeld = false; }

void ALCPlayerController::OnInteract(const FInputActionValue&)
{
	if (Blocked() || bPhone) return;
	if (!Nearby.IsEmpty()) Perform(Nearby);
}

void ALCPlayerController::OnPhone(const FInputActionValue&)
{
	if (Blocked()) return;
	TogglePhone();
}

void ALCPlayerController::OnMenu(const FInputActionValue&)
{
	if (!Hud) return;
	if (Hud->IsModalOpen()) Hud->CloseModal();
	else Hud->OpenSettings();
	RefreshInputMode();
}

void ALCPlayerController::OnGuide(const FInputActionValue&)
{
	if (Hud && !Hud->IsModalOpen()) { Hud->OpenGuide(); RefreshInputMode(); }
}

void ALCPlayerController::OnLog(const FInputActionValue&)
{
	if (Hud && !Hud->IsModalOpen()) { Hud->OpenLog(); RefreshInputMode(); }
}

void ALCPlayerController::OnQuest(const FInputActionValue&)
{
	if (Hud && !Hud->IsModalOpen()) Hud->ToggleQuestbar();
}

void ALCPlayerController::OnTravel(int32 Index)
{
	if (Blocked() || bPhone || !Hud) return;
	const FString Id = Hud->DestinationForKey(Index);
	if (!Id.IsEmpty()) MoveTo(Id);
}

// ---------------------------------------------------------------- settings

float ALCPlayerController::SetSensitivity(float Value)
{
	Sensitivity = FMath::Clamp(Value, 0.2f, 3.f);
	if (ULastCutGame* G = ULastCutGame::Get(this))
	{
		if (G->Settings()) { G->Settings()->Sensitivity = Sensitivity; G->SaveSettings(); }
	}
	return Sensitivity;
}

void ALCPlayerController::SetQuality(int32 Level)
{
	Quality = FMath::Clamp(Level, 0, 4);
	if (UGameUserSettings* S = UGameUserSettings::GetGameUserSettings())
	{
		S->SetOverallScalabilityLevel(Quality);
		S->ApplySettings(false);
	}
	if (ULastCutGame* G = ULastCutGame::Get(this))
	{
		if (G->Settings()) { G->Settings()->Quality = Quality; G->SaveSettings(); }
	}
}

bool ALCPlayerController::IsFullscreen() const
{
	const UGameUserSettings* S = UGameUserSettings::GetGameUserSettings();
	return S && S->GetFullscreenMode() != EWindowMode::Windowed;
}

void ALCPlayerController::SetFullscreen(bool bFull)
{
	if (UGameUserSettings* S = UGameUserSettings::GetGameUserSettings())
	{
		S->SetFullscreenMode(bFull ? EWindowMode::WindowedFullscreen : EWindowMode::Windowed);
		if (bFull) S->SetScreenResolution(S->GetDesktopResolution());
		S->ApplySettings(false);
	}
}

void ALCPlayerController::QuitToDesktop()
{
	UKismetSystemLibrary::QuitGame(this, this, EQuitPreference::Quit, false);
}

bool ALCPlayerController::IsSoundOn() const
{
	const ULastCutGame* G = ULastCutGame::Get(this);
	return G && G->Settings() && G->Settings()->bSound;
}

void ALCPlayerController::SetSoundOn(bool bOn)
{
	if (ULastCutGame* G = ULastCutGame::Get(this))
	{
		if (G->Settings()) { G->Settings()->bSound = bOn; G->SaveSettings(); }
	}
}

void ALCPlayerController::PlayTone(bool bSuccess)
{
	// Two rising triangle-wave blips for success, one low blip otherwise (beep() in ui.js).
	if (!IsSoundOn()) return;
	const int32 Rate = 44100;
	TArray<int16> Samples;
	const float Notes[2] = {490.f, 735.f};
	const int32 Count = bSuccess ? 2 : 1;
	Samples.SetNumZeroed(Rate * (0.055f * Count + 0.14f));
	for (int32 n = 0; n < Count; ++n)
	{
		const float F = bSuccess ? Notes[n] : 330.f;
		const int32 Start = (int32)(Rate * 0.055f * n), Len = (int32)(Rate * 0.13f);
		for (int32 i = 0; i < Len && Start + i < Samples.Num(); ++i)
		{
			const float T = i / (float)Rate, Phase = FMath::Frac(T * F);
			const float Tri = 4.f * FMath::Abs(Phase - 0.5f) - 1.f;
			const float Env = 0.07f * FMath::Exp(-T * 33.f);
			Samples[Start + i] = (int16)FMath::Clamp(Samples[Start + i] + Tri * Env * 32767.f * 3.f, -32767.f, 32767.f);
		}
	}
	USoundWaveProcedural* Wave = NewObject<USoundWaveProcedural>(this);
	Wave->SetSampleRate(Rate);
	Wave->NumChannels = 1;
	Wave->Duration = Samples.Num() / (float)Rate;
	Wave->SoundGroup = SOUNDGROUP_Default;
	Wave->bLooping = false;
	Wave->QueueAudio(reinterpret_cast<const uint8*>(Samples.GetData()), Samples.Num() * sizeof(int16));
	UGameplayStatics::PlaySound2D(this, Wave);
}
