package com.barksoft.stitch

import org.junit.Assert.*
import org.junit.Test

class PickerFixtureTest {
    private val workspace =
        javaClass.getResourceAsStream("/picker.json")!!.bufferedReader().use {
            wire.decodeFromString<Workspace>(it.readText())
        }

    @Test
    fun invalidCoordinatesDoNotReachTheMap() {
        val ride = workspace.activities.first()
        val start = listOf(53.3, -1.7)
        val end = listOf(53.4, -1.8)
        assertEquals(listOf(start, end), ride.copy(coordinates = listOf(start, end)).route)
        for (bad in listOf(emptyList(), listOf(51.0), listOf(90.1, 0.0), listOf(51.0, -181.0))) {
            assertTrue(ride.copy(coordinates = listOf(start, bad, end)).route.isEmpty())
        }
    }

    @Test
    fun onlyTheCompleteSampleCanBeMerged() {
        val sample = javaClass.getResourceAsStream("/preview.json")!!.bufferedReader().use {
            wire.decodeFromString<Preview>(it.readText())
        }
        val (second, first, other) = workspace.activities
        val initial = emptyList<Recording>()
        val partial = selectActivity(initial, second)
        val complete = selectActivity(partial, first)
        assertFalse(canMergeSample(initial, sample))
        assertFalse(canMergeSample(partial, sample))
        assertFalse(canMergeSample(listOf(first, other), sample))
        assertTrue(canMergeSample(complete, sample))
        assertFalse(canMergeSample(selectActivity(complete, first), sample))
        assertEquals("26.51", km(complete.sumOf { it.distance }))
        assertEquals("1:10:00", duration(complete.sumOf { it.moving }))
        assertEquals("3 min 08 sec", gapTime(sample.joins.single().seconds))
    }

    @Test
    fun localDayGroupingAndSearch() {
        val items = workspace.activities
        // The walk starts after local midnight but has a UTC date one day earlier.
        val groups = activityGroups(items, "")
        assertEquals(
            listOf(listOf(2L, 1L, 3L, 4L), listOf(5L, 6L), listOf(7L)),
            groups.values.map { rows -> rows.map { it.id } },
        )
        assertEquals(listOf(1L), activityGroups(items, "HiLLs").values.flatten().map { it.id })
        assertTrue(activityGroups(items, "No such session").isEmpty())
        assertEquals(listOf("processing", "complete"), workspace.recent.map { it.state })
    }

    @Test
    fun sampleLocksExplainTheConflictWithoutChangingLiveSelectionRules() {
        val items = workspace.activities
        val watch = items.first { it.id == 3L }
        val virtual = items.first { it.id == 4L }
        val ride = items.take(2).fold(emptyList<Recording>(), ::selectActivity)
        assertEquals(listOf(1L, 2L), ride.map { it.id })
        items.drop(2).forEach { assertNotNull(it.pickerBlocker(emptyList(), demo = true)) }
        ride.forEach { part ->
            assertNull(part.pickerBlocker(ride, demo = true))
            assertEquals("selection_overlap", watch.pickerBlocker(listOf(part), demo = true)?.event)
            assertEquals("selection_sport", virtual.pickerBlocker(listOf(part), demo = true)?.event)
        }
        assertNull(virtual.pickerBlocker(emptyList(), demo = false))
        assertNull(watch.pickerBlocker(emptyList(), demo = false))
    }
}
