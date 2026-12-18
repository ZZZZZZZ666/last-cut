#pragma once

#include "CoreMinimal.h"

// Scene layout shared by the world builder and the player. Positions are authored in the web build's units
// (dist/world.js): metres, +x to the right when facing +z, y up. LC::ToUE converts them to Unreal centimetres
// (X forward = web z, Y right = web x, Z up = web y), so the numbers can be copied from world.js unchanged.
namespace LC
{
	enum class EPlace : uint8 { Home, Street };

	// The flat sits on the third floor of a building behind the street, turned round so that its big window
	// faces the same afternoon sun as the street front, and looks out over real geometry.
	inline FVector PlaceOrigin(EPlace Place)
	{
		return Place == EPlace::Home ? FVector(4600.0, 0.0, 700.0) : FVector::ZeroVector;
	}
	inline bool Turned(EPlace Place) { return Place == EPlace::Home; }
	inline FVector ToUE(EPlace Place, double X, double Y, double Z)
	{
		return Turned(Place) ? PlaceOrigin(Place) + FVector(-Z * 100.0, -X * 100.0, Y * 100.0)
			: PlaceOrigin(Place) + FVector(Z * 100.0, X * 100.0, Y * 100.0);
	}
	// Unreal position back to web (x, z) of the given place.
	inline FVector2D FromUE(EPlace Place, const FVector& P)
	{
		const FVector L = P - PlaceOrigin(Place);
		return Turned(Place) ? FVector2D(-L.Y / 100.0, -L.X / 100.0) : FVector2D(L.Y / 100.0, L.X / 100.0);
	}
	// Web yaw: forward is (sin yaw, cos yaw) in (x, z). Unreal yaw in degrees.
	inline double YawToUE(EPlace Place, double WebYaw) { return FMath::RadiansToDegrees(WebYaw) + (Turned(Place) ? 180.0 : 0.0); }
	inline double YawFromUE(EPlace Place, double UEYaw) { return FMath::DegreesToRadians(UEYaw - (Turned(Place) ? 180.0 : 0.0)); }

	struct FGoal
	{
		FString Id;
		double X, Z;          // where the player stands to use it
		double LookX, LookZ;  // what the player faces
		double Aim;           // height looked at
		double Hit[6];        // x0, y0, z0, x1, y1, z1 of the clickable box
	};

	struct FHomeDims { double L, R, N, F, H; };
	inline const FHomeDims HOME = {-4.7, 4.7, -2.55, 6.55, 3.0};

	struct FUnit { const TCHAR* Id; double Cx; const TCHAR* Wall; const TCHAR* Door; const TCHAR* Neighbor; const TCHAR* Room; const TCHAR* Name; };
	inline const FUnit UNITS[] = {
		{TEXT("neighbor1"), -4.6, TEXT("#ecd2bf"), TEXT("#7d4f3a"), TEXT("aunt"), TEXT("101"), TEXT("王阿姨")},
		{TEXT("neighbor2"), 0.4, TEXT("#d3e0d6"), TEXT("#3f5f73"), TEXT("chen"), TEXT("102"), TEXT("小陈")},
		{TEXT("neighbor3"), 5.4, TEXT("#e0d8e6"), TEXT("#5d4a6b"), TEXT("zhou"), TEXT("103"), TEXT("周叔")}};

	const TArray<FGoal>& Goals(EPlace Place);
	const FGoal* FindGoal(EPlace Place, const FString& Id);
	// x0, z0, x1, z1 rectangles the player cannot walk through.
	const TArray<FBox2D>& Blockers(EPlace Place);
	// x0, z0, x1, z1 walkable bounds.
	FBox2D Limits(EPlace Place);
	bool Free(EPlace Place, double X, double Z);
	// Grid search for walking routes around furniture (routeTo in world.js). Returns way points in web units.
	TArray<FVector2D> Route(EPlace Place, double FromX, double FromZ, double ToX, double ToZ);
}
