package dev.redfox.messages.core.data.scheduled

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class RearmTest {
    private val now = 1_000_000_000L

    @Test
    fun `a future message keeps its time`() = assertEquals(now + 5_000, rearmAt(now + 5_000, now))

    @Test
    fun `an overdue message is sent right away`() = assertEquals(now + 1_000, rearmAt(now - 10 * 60_000, now))

    @Test
    fun `one due this minute is left to its own alarm`() {
        assertNull(rearmAt(now, now))
        assertNull(rearmAt(now - 30_000, now))
    }
}
