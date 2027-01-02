package app.tastelog.mobile

import java.security.KeyPairGenerator
import java.security.Signature

import org.junit.Assert.*
import org.junit.Test
import java.time.ZonedDateTime

class PhoneControlsTest {
    @Test fun promptsRequireTheMatchingSignerAndCannotBeReplayed() {
        val keys = KeyPairGenerator.getInstance("EC").apply { initialize(256) }
        val pair = keys.generateKeyPair()
        fun signer() = Signature.getInstance("SHA256withECDSA").apply { initSign(pair.private) }
        val challenge = UnlockChallenge(signer(), pair.public)
        assertFalse(challenge.verify(null))
        assertFalse(challenge.verify(signer()))
        assertTrue(challenge.verify(challenge.signer))
        assertFalse(challenge.verify(challenge.signer))
        val wrongKey = UnlockChallenge(signer(), keys.generateKeyPair().public)
        assertFalse(wrongKey.verify(wrongKey.signer))
    }

    @Test fun optedOutUntilAuthenticatedAndNeverPersistAnUnlockedSession() {
        val initial = GateState(enabled = false)
        assertFalse(initial.paused().locked)
        val activated = initial.authenticated()
        assertTrue(activated.enabled)
        assertFalse(activated.locked)
        assertTrue(activated.paused().locked)
        assertTrue(GateState(activated.enabled).locked)
        assertFalse(activated.paused().authenticated().locked)
    }

    @Test fun dailyLocalTimeAfterAndExactlyAtScheduledMinute() {
        val now = ZonedDateTime.parse("2026-06-12T19:59:59+03:00[Asia/Riyadh]")
        val due = now.plusSeconds(1)
        assertEquals(due, nextReminder(now, 1200))
        assertEquals(due.plusDays(1), nextReminder(due, 1200))
        assertEquals(due.plusDays(1), nextReminder(due.plusHours(2), 1200))
        assertEquals(due.plusHours(4), nextReminder(due, 0))
    }

    @Test fun skipMissingHourAndReturnToRequestedLocalTimeTomorrow() {
        val now = ZonedDateTime.parse("2026-03-08T00:00:00-05:00[America/New_York]")
        val today = nextReminder(now, 150)
        assertEquals(3, today.hour)
        assertEquals(30, today.minute)
        val tomorrow = nextReminder(today, 150)
        assertEquals(9, tomorrow.dayOfMonth)
        assertEquals(2, tomorrow.hour)
        assertEquals(30, tomorrow.minute)
    }

    @Test fun repeatedHourDoesNotCreateTwoReminders() {
        val start = ZonedDateTime.parse("2026-11-01T00:00:00-04:00[America/New_York]")
        val first = nextReminder(start, 90)
        assertEquals(first.toLocalDate().plusDays(1), nextReminder(first, 90).toLocalDate())
    }

    @Test fun onlyStaticNavigationActionsAreExposed() {
        assertEquals(setOf("ADD", "SEARCH", "DIARY"), Shortcut.entries.map { it.name }.toSet())
        assertEquals(3, Shortcut.entries.map { it.action }.distinct().size)
    }
}
