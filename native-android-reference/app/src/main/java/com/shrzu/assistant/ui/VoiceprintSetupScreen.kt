package com.shrzu.assistant.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/**
 * Dedicated Voiceprint Setup screen for 15-second owner enrollment,
 * Picovoice Porcupine ("Hey Shrzu") + Eagle speaker verification config,
 * and Android Extend Unlock / Smart Lock hands-free guide.
 */
@Composable
fun VoiceprintSetupScreen(
    isEnrolled: Boolean,
    enrollmentProgress: Float,
    isRecording: Boolean,
    picovoiceKey: String,
    matchThreshold: Float,
    extendUnlockEnabled: Boolean,
    onPicovoiceKeyChange: (String) -> Unit,
    onThresholdChange: (Float) -> Unit,
    onToggleRecord: () -> Unit,
    onExtendUnlockToggle: (Boolean) -> Unit
) {
    val bgBrush = Brush.verticalGradient(listOf(Color(0xFF151124), Color(0xFF0B0813)))

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(bgBrush)
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Text(
            text = "Voiceprint Setup",
            fontSize = 22.sp,
            fontWeight = FontWeight.SemiBold,
            color = Color.White
        )
        Text(
            text = "Record a 15-second sample so Shrzu responds only to your voice.",
            fontSize = 13.sp,
            color = Color(0xB3F8F5FF)
        )

        // 15-Second Enrollment Card
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = Color(0x14FFFFFF),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    text = if (isEnrolled) "Owner Voiceprint Ready (15s)" else "Step 1: Record 15s Sample",
                    fontWeight = FontWeight.Medium,
                    color = Color.White
                )
                LinearProgressIndicator(
                    progress = { enrollmentProgress.coerceIn(0f, 1f) },
                    modifier = Modifier.fillMaxWidth().height(8.dp),
                    color = Color(0xFFF472B6),
                    trackColor = Color(0x26FFFFFF)
                )
                Button(
                    onClick = onToggleRecord,
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth().height(48.dp)
                ) {
                    Text(if (isRecording) "Stop Recording" else "Start 15s Voice Enrollment")
                }
            }
        }

        // Picovoice Porcupine & Eagle Configuration
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = Color(0x14FFFFFF),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    text = "Step 2: Picovoice Porcupine & Eagle",
                    fontWeight = FontWeight.Medium,
                    color = Color.White
                )
                OutlinedTextField(
                    value = picovoiceKey,
                    onValueChange = onPicovoiceKeyChange,
                    label = { Text("Picovoice AccessKey") },
                    visualTransformation = PasswordVisualTransformation(),
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                Text(
                    text = "Owner Verification Threshold: ${(matchThreshold * 100).toInt()}%",
                    fontSize = 12.sp,
                    color = Color(0xB3F8F5FF)
                )
                Slider(
                    value = matchThreshold,
                    onValueChange = onThresholdChange,
                    valueRange = 0.4f..0.95f
                )
            }
        }

        // Extend Unlock / Smart Lock Guide Toggle
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = Color(0x14FFFFFF),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Extend Unlock / Lock Screen Assistant",
                        fontWeight = FontWeight.Medium,
                        color = Color.White
                    )
                    Switch(checked = extendUnlockEnabled, onCheckedChange = onExtendUnlockToggle)
                }
                if (extendUnlockEnabled) {
                    Text(
                        text = "Open Android Settings > Security & privacy > More security settings > Extend Unlock (Smart Lock). Enable Trusted Places (Home) or Trusted Devices so Shrzu can wake directly via setShowWhenLocked(true) and setTurnScreenOn(true).",
                        fontSize = 12.sp,
                        lineHeight = 18.sp,
                        color = Color(0xCCF8F5FF)
                    )
                }
            }
        }
    }
}
